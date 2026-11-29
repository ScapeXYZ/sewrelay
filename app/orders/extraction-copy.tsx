"use client";

import { useState } from "react";
import { Button } from "../ui/components";

export function CopyDraft({text}:{text:string}) {
  const [message,setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Draft copied.");
    } catch {
      setMessage("Copy is unavailable. You can select and copy the draft text.");
    }
  }
  return <div><Button type="button" tone="quiet" onClick={copy}>Copy draft</Button>
    <span role="status"> {message}</span></div>;
}
