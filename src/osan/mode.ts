// Set at build time on Vercel. No browser access to SQLite or the operator API.
export const browserMode = process.env.NEXT_PUBLIC_OSAN_WEB === "1";
