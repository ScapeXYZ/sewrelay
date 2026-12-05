"use client";

import { useState } from "react";

export function PasswordField() {
  const [visible, setVisible] = useState(false);
  return <div className="password-field">
    <label htmlFor="owner-password">Password</label>
    <div>
      <input id="owner-password" type={visible ? "text" : "password"} name="password" autoComplete="current-password" required maxLength={256} />
      <button type="button" className="quiet password-toggle" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} aria-controls="owner-password" onClick={() => setVisible(value => !value)}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
          <circle cx="12" cy="12" r="2.5" />
          {visible && <path d="M3 3l18 18" />}
        </svg>
      </button>
    </div>
  </div>;
}
