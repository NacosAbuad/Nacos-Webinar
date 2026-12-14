import Link from "next/link";
import { event } from "@/lib/event";
import { EventFacts } from "../event-facts";

export default function Thanks() {
  return (
    <div className="wrap narrow page">
      <h1>You're registered.</h1>
      <p className="summary">
        Thanks for signing up for {event.title}. We'll email the materials after the session.
      </p>
      <EventFacts />
      <p style={{ marginTop: 24 }}>
        <Link href="/">Back to the event page</Link>
      </p>
    </div>
  );
}
