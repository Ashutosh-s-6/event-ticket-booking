const indianRupee = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
});
const eventDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short",
  hour: "numeric", minute: "2-digit",
});

export function formatPaise(value: bigint | number | string) {
  const paise = BigInt(value);
  const rupees = indianRupee.format(paise / 100n);
  const fraction = paise % 100n;
  return fraction ? `${rupees}.${fraction.toString().padStart(2, "0")}` : rupees;
}

export function rupeesToPaise(value: string) {
  const text = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [rupees, fraction = ""] = text.split(".");
  const total = BigInt(rupees) * 100n + BigInt(fraction.padEnd(2, "0"));
  return total <= 2_147_483_647n ? Number(total) : null;
}

export function formatEventDate(value: string) {
  return `${eventDate.format(new Date(value))} IST`;
}
