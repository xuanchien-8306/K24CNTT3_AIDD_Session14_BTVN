export function calculatePreview(service, weight, express) {
  const w = Number(weight);
  if (!(w > 0)) return 0;
  let preview = {wash: 15000, wash_dry: 20000, wash_iron: 30000}[service] * w;
  if (w >= 5) preview = preview * 0.9;
  if (express) preview = preview * 1.3;
  return Math.round(preview);
}
