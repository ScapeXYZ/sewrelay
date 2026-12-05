"use client";

import { useEffect, useRef, useState } from "react";
import { celoMainnet, createWalletConnection, type InjectedProvider, type WalletView } from "./wallet-connection";
import styles from "./workspace.module.css";

function WalletIcon() {
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 7V5a2 2 0 0 1 2-2h12v4M4 7h15a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z" /><path d="M21 11h-5a2 2 0 1 0 0 4h5" /></svg>;
}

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
      <button type="button" className={styles.navControl} disabled={busy} onClick={() => {
        const { ethereum } = window as Window & { ethereum?: InjectedProvider };
        void connection.current?.connect(ethereum);
      }}><WalletIcon />{busy ? "Connecting…" : "Connect wallet"}</button>
      {message && <p className={styles.walletNotice} role="status">{message}</p>}
    </> : <details>
      <summary aria-label="Connected wallet" title={address} className={styles.navControl}>
        <WalletIcon /><span>{address.slice(0, 6)}…{address.slice(-4)}</span>
        <span className={styles.connectionDot} data-celo={chain === celoMainnet} aria-hidden="true" />
      </summary>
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
