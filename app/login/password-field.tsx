"use client";

import { useState } from "react";

export function PasswordField() {
  const [visible, setVisible] = useState(false);
  return <div className="password-field">
    <label htmlFor="owner-password">Password</label>
    <div>
      <input id="owner-password" type={visible ? "text" : "password"} name="password" autoComplete="current-password" required maxLength={256} />
      <button type="button" className="quiet" aria-controls="owner-password" onClick={() => setVisible(value => !value)}>
        {visible ? "Hide password" : "Show password"}
      </button>
    </div>
  </div>;
}
