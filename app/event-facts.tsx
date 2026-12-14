import { event } from "@/lib/event";

export function EventFacts() {
  const facts = [
    ["Date", event.date],
    ["Time", event.time],
    ["Time zone", event.timeZone],
    ["Speaker", event.speaker],
    ["Where", event.platform],
  ];
  return (
    <dl className="facts">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
