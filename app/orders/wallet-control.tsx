"use client";

import { useEffect, useRef, useState } from "react";
import { celoMainnet, createWalletConnection, type InjectedProvider, type WalletView } from "./wallet-connection";
import styles from "./workspace.module.css";

export function WalletControl() {
  const [view, setView] = useState<WalletView>({});
  const connection = useRef<ReturnType<typeof createWalletConnection> | null>(null);
  useEffect(() => {
    const wallet = createWalletConnection(next => {
      if (connection.current === wallet) setView(next);
    });
    connection.current = wallet;
    return () => {
      connection.current = null;
      wallet.disconnect();
    };
  }, []);

  const { address, chain, busy, message } = view;
  return <div className={styles.wallet}>
    {!address ? <>
      <button type="button" className="quiet" disabled={busy} onClick={() => {
        const { ethereum } = window as Window & { ethereum?: InjectedProvider };
        void connection.current?.connect(ethereum);
      }}>{busy ? "Connecting…" : "Connect wallet"}</button>
      {message && <p className={styles.walletNotice} role="status">{message}</p>}
    </> : <details>
      <summary aria-label="Connected wallet" title={address}>{address.slice(0, 6)}…{address.slice(-4)}</summary>
      <div className={styles.walletPanel}>
        <strong>{chain === celoMainnet ? "Celo mainnet (42220)" : chain ? "Chain " + BigInt(chain).toString() : "Network unknown"}</strong>
        <p>Address shared by your browser wallet. Payments remain unavailable.</p>
        {chain !== celoMainnet && <button type="button" className="quiet" disabled={busy}
          onClick={() => void connection.current?.switchToCelo()}>Switch to Celo</button>}
        <button type="button" className="quiet" onClick={() => connection.current?.disconnect()}>Disconnect from SewRelay</button>
        {message && <p role="status">{message}</p>}
      </div>
    </details>}
  </div>;
}
