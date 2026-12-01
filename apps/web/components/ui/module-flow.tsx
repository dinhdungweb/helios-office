import type { Route } from "next";
import Link from "next/link";
import type { Icon } from "@/lib/icons";

export type ModuleFlowStep = {
  title: string;
  role: string;
  icon: Icon;
  links: Array<{ label: string; href: string }>;
};

export function ModuleFlow({ title, description, steps }: { title: string; description: string; steps: ModuleFlowStep[] }) {
  return (
    <section className="module-flow" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <p>{description}</p>
      </header>
      <ol>
        {steps.map(({ title: stepTitle, role, icon: StepIcon, links }) => (
          <li key={stepTitle}>
            <section className="admin-dashboard-panel module-flow-card">
              <header>
                <span><StepIcon size={23} weight="duotone" aria-hidden="true" /></span>
                <div>
                  <h3>{stepTitle}</h3>
                  <small>{role}</small>
                </div>
              </header>
              <ul>
                {links.map(({ label, href }) => (
                  <li key={href}><Link href={href as Route}>{label}</Link></li>
                ))}
              </ul>
            </section>
          </li>
        ))}
      </ol>
    </section>
  );
}
