const glyphs = {
  shirt: <path d="M8 4 3 7l2 5 3-1v9h8v-9l3 1 2-5-5-3a4 4 0 0 1-8 0Z" />,
  shop: <><path d="M4 10v10h16V10M3 7l2-3h14l2 3v3a3 3 0 0 1-4.5 2.6A3 3 0 0 1 12 12a3 3 0 0 1-4.5.6A3 3 0 0 1 3 10Z" /><path d="M10 20v-5h4v5M3 8h18" /></>,
  shield: <><path d="m12 3 8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6Z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>,
  wallet: <><path d="M20 9V7a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h13a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V8" /><path d="M21 14h-5v3h5" /></>,
};

export function LandingIcon({ name }: { name: keyof typeof glyphs }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">{glyphs[name]}</svg>;
}