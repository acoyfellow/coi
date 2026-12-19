// Pi extension for coi (set COI_URL and optional COI_TOKEN).
export const COI_URL = process.env.COI_URL || "https://coi.customer0.dev";

export async function coiRpc(name, args) {
  const res = await fetch(`${COI_URL}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(process.env.COI_TOKEN ? { authorization: `Bearer ${process.env.COI_TOKEN}` } : {})
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: "tools/call", params: { name, arguments: args } })
  });
  const body = await res.json();
  if (body.error) throw new Error(body.error.message);
  return JSON.parse(body.result.content[0].text);
}
