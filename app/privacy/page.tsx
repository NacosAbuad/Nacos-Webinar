import Link from "next/link";
import { config } from "@/lib/config";
import { event } from "@/lib/event";

export const metadata = { title: `Privacy note | ${event.title}` };

export default function Privacy() {
  const contact = process.env.CONTACT_EMAIL;
  return (
    <div className="wrap narrow page stack">
      <h1>Privacy note</h1>
      <h2>What we collect</h2>
      <p>Your full name, email address, phone number, and the time you registered and gave consent.</p>
      <h2>Why</h2>
      <p>
        Only to run this webinar: to confirm your place and send you the materials. Your details are not sold, shared
        with other registrants or used for anything else.
      </p>
      <h2>Who can see it</h2>
      <p>The {event.organizer} organizers. Our hosting, database and email providers process it on our behalf.</p>
      <h2>Deleting your details</h2>
      <p>
        {contact ? (
          <>Email <a href={`mailto:${contact}`}>{contact}</a> and we will delete your record.</>
        ) : (
          <>Ask any {event.organizer} organizer and we will delete your record.</>
        )}{" "}
        You have this right under the Nigeria Data Protection Act 2023.
      </p>
      <p className="muted small">Download links in our emails expire after {config.linkExpiryDays} days.</p>
      <p><Link href="/">Back to the event page</Link></p>
    </div>
  );
}
