import { event } from "@/lib/event";
import { EventFacts } from "./event-facts";
import { RegisterForm } from "./register-form";

export default function Home() {
  return (
    <div className="wrap landing">
      <section aria-labelledby="title">
        <h1 id="title">{event.title}</h1>
        <p className="summary">{event.summary}</p>
        <a className="button wide mobile-only" href="#register">Register</a>
        <EventFacts />
        <div className="agenda">
          <h2>Agenda</h2>
          <ol>
            {event.agenda.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
        </div>
      </section>
      <section id="register" className="panel" aria-labelledby="register-title">
        <h2 id="register-title">Register</h2>
        <p className="muted small" style={{ margin: "4px 0 20px" }}>
          Get the webinar materials in your inbox after the session.
        </p>
        <RegisterForm />
      </section>
    </div>
  );
}
