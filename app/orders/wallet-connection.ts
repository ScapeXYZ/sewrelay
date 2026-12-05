export const celoMainnet = "0xa4ec";

type Listener = (value: unknown) => void;
export type InjectedProvider = {
  request(args: { method: string; params?: readonly unknown[] }): Promise<unknown>;
  on(event: string, listener: Listener): unknown;
  removeListener(event: string, listener: Listener): unknown;
};

export type WalletView = { address?: string; chain?: string | undefined; busy?: boolean; message?: string | undefined };

function account(value: unknown) {
  const address: unknown = Array.isArray(value) ? value[0] : undefined;
  return typeof address === "string" && /^0x[\da-f]{40}$/i.test(address) ? address : undefined;
}

function chainId(value: unknown) {
  return typeof value === "string" && /^0x[\da-f]{1,64}$/i.test(value)
    ? "0x" + BigInt(value).toString(16) : undefined;
}

function errorCode(error: unknown) {
  return error && typeof error === "object" && "code" in error ? error.code : undefined;
}

export function createWalletConnection(render: (view: WalletView) => void) {
  let view: WalletView = {};
  let current: InjectedProvider | undefined;
  let unsubscribe: (() => void) | undefined;
  let generation = 0;
  let networkRevision = 0;

  function update(next: WalletView) {
    view = next;
    render(next);
  }

  function disconnect(message?: string) {
    generation++;
    current = undefined;
    const cleanup = unsubscribe;
    unsubscribe = undefined;
    try { cleanup?.(); } catch { /* A disconnected provider may refuse cleanup. */ }
    update({ message });
  }

  async function connect(provider: InjectedProvider | undefined) {
    if (view.busy || current) return;
    if (!provider || typeof provider.request !== "function" || typeof provider.on !== "function" ||
        typeof provider.removeListener !== "function") {
      update({ message: "No compatible browser wallet found." });
      return;
    }
    const attempt = ++generation;
    update({ busy: true });
    try {
      let address = account(await provider.request({ method: "eth_requestAccounts" }));
      if (attempt !== generation) return;
      if (!address) {
        disconnect("The wallet did not share an account.");
        return;
      }

      let chain: string | undefined;
      const accountsChanged: Listener = value => {
        if (attempt !== generation) return;
        address = account(value);
        if (!address) disconnect("The wallet disconnected.");
        else if (current) update({ ...view, address });
      };
      const chainChanged: Listener = value => {
        if (attempt !== generation) return;
        networkRevision++;
        chain = chainId(value);
        if (current) update({ ...view, chain });
      };
      const disconnected = () => {
        if (attempt === generation) disconnect("The wallet disconnected.");
      };
      unsubscribe = () => {
        provider.removeListener("accountsChanged", accountsChanged);
        provider.removeListener("chainChanged", chainChanged);
        provider.removeListener("disconnect", disconnected);
      };
      provider.on("accountsChanged", accountsChanged);
      provider.on("chainChanged", chainChanged);
      provider.on("disconnect", disconnected);
      const revision = networkRevision;
      const snapshot = chainId(await provider.request({ method: "eth_chainId" }));
      if (attempt !== generation) return;
      if (revision === networkRevision) chain = snapshot;
      if (!chain) throw new Error("Invalid chain");
      current = provider;
      update({ address, chain });
    } catch (error) {
      if (attempt === generation) disconnect(errorCode(error) === 4001
        ? "Wallet connection declined." : "Could not connect to the wallet.");
    }
  }

  async function switchToCelo() {
    const provider = current;
    if (!provider || view.busy || view.chain === celoMainnet) return;
    const attempt = generation;
    update({ ...view, busy: true, message: undefined });
    try {
      await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: celoMainnet }] });
      if (attempt !== generation) return;
      const revision = networkRevision;
      const snapshot = chainId(await provider.request({ method: "eth_chainId" }));
      if (attempt !== generation) return;
      const chain = revision === networkRevision ? snapshot : view.chain;
      update({ ...view, chain, busy: false, message: chain === celoMainnet ? undefined : "The wallet has not switched to Celo." });
    } catch (error) {
      if (attempt !== generation) return;
      const code = errorCode(error);
      update({ ...view, busy: false, message: code === 4001 ? "Network switch declined."
        : code === 4902 ? "Add Celo mainnet in your wallet, then try again."
        : "Could not switch networks. You can switch in your wallet." });
    }
  }

  return { connect, switchToCelo, disconnect };
}
