import { wedding } from "@/content/wedding";
import { CalendarIcon, ChurchIcon, CocktailIcon, MoonStarsIcon, PinIcon } from "./Icons";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";
import { SkyScene, type SceneName } from "./SkyScene";
import { googleCalendarUrl } from "./time";
import styles from "./TheDay.module.css";

type Stop = {
  id: string;
  scene: SceneName;
  Icon: typeof ChurchIcon;
  time: string;
  dateTime?: string;
  kind: string;
  name: string;
  venue: string;
  area: string;
  note: string;
  mapsUrl: string;
};

/**
 * The timeline as guests scroll it: midday ceremony, cocktails by the water at
 * sunset, then the reception under the stars. Venue facts come from
 * content/wedding.ts; the cocktail-hour split is presentation only, so the
 * calendar file and emails still describe two events.
 */
function stops(): Stop[] {
  const { date, events } = wedding;
  const [ceremony, reception] = events;
  return [
    {
      id: ceremony.id,
      scene: "day",
      Icon: ChurchIcon,
      time: ceremony.startDisplay,
      dateTime: `${date.iso}T${ceremony.startLocal}`,
      kind: ceremony.kind,
      name: ceremony.name,
      venue: ceremony.venue,
      area: ceremony.area,
      note: ceremony.note,
      mapsUrl: ceremony.mapsUrl,
    },
    {
      id: "cocktails",
      scene: "sunset",
      Icon: CocktailIcon,
      time: reception.startDisplay,
      dateTime: `${date.iso}T${reception.startLocal}`,
      kind: "Cocktail hour · At sunset",
      name: "Golden Hour on the Shore",
      venue: reception.venue,
      area: reception.area,
      note: "Drinks by the water as the sun sets over the Red Sea. Ain Sokhna is roughly a 90-minute drive from El Rehab.",
      mapsUrl: reception.mapsUrl,
    },
    {
      id: reception.id,
      scene: "night",
      Icon: MoonStarsIcon,
      time: "Nightfall",
      kind: reception.kind,
      name: reception.name,
      venue: reception.venue,
      area: reception.area,
      note: "Dinner and dancing under the stars, with the sea breeze for company.",
      mapsUrl: reception.mapsUrl,
    },
  ];
}

export function TheDay({ prelude }: { prelude?: React.ReactNode }) {
  const { date } = wedding;
  const items = stops();

  return (
    <SkyScene id="the-day" className={styles.section} aria-labelledby="day-title" prelude={prelude}>
      <div className={styles.inner}>
        <Reveal className={styles.heading}>
          <SectionHeading
            id="day-title"
            eyebrow="The day"
            title={
              <>
                From the altar <em>to the sea</em>
              </>
            }
            lede={`${date.weekday}, ${date.display}. All times are Cairo time.`}
          />
        </Reveal>

        <ol className={styles.timeline}>
          {items.map((stop) => {
            const Icon = stop.Icon;
            return (
              <li key={stop.id} className={styles.stop} data-scene={stop.scene}>
                <Reveal className={styles.item}>
                  <span className={styles.node} aria-hidden="true">
                    <Icon size={30} />
                  </span>
                  <article className={styles.card} aria-labelledby={`event-${stop.id}`}>
                    <p className={styles.time}>
                      {stop.dateTime ? <time dateTime={stop.dateTime}>{stop.time}</time> : stop.time}
                    </p>
                    <p className={`eyebrow ${styles.kind}`}>{stop.kind}</p>
                    <h3 id={`event-${stop.id}`} className={styles.name}>
                      {stop.name}
                    </h3>
                    <p className={styles.venue}>{stop.venue}</p>
                    <p className={styles.area}>{stop.area}</p>
                    <p className={styles.note}>{stop.note}</p>
                    <a
                      className={styles.mapLink}
                      href={stop.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <PinIcon size={18} />
                      <span>Open in Maps</span>
                      <span className="visually-hidden"> for {stop.venue} (opens in a new tab)</span>
                    </a>
                  </article>
                </Reveal>
              </li>
            );
          })}
        </ol>

        <div className={styles.finale} data-scene="finale">
          <Reveal className={styles.calendar} delay={150}>
            <p className={styles.calendarLabel}>
              <CalendarIcon size={22} />
              <span>Save the date</span>
            </p>
            <div className={styles.calendarLinks}>
              <a className={styles.calButton} href="/api/calendar.ics" download>
                Apple &amp; Outlook
              </a>
              <a
                className={styles.calButton}
                href={googleCalendarUrl()}
                target="_blank"
                rel="noopener noreferrer"
              >
                Google Calendar
                <span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            </div>
          </Reveal>
        </div>
      </div>
    </SkyScene>
  );
}
