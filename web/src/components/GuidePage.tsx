import type { ReactNode } from 'react';
import type { SettingsView } from '../../../shared/types';
import { guideContent } from '../guide-content';
import { useI18n } from '../i18n';
import { sampleCommand } from '../presets';
import { AddressBar, CopyButton, Icon } from './ui';

const toneClass = { ok: 'bg-ok', warn: 'bg-warn', fail: 'bg-fail', signal: 'bg-signal' };
const LOCAL_COMMAND = 'npx echo-pulsar --target http://localhost:3000/webhook';

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={`guide-${id}`} className="card grid scroll-mt-4 grid-cols-[minmax(0,1fr)] gap-4">
      <h2 className="text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="space-y-3">
      {items.map((text, index) => (
        <li key={index} className="flex gap-3">
          <span className="bg-inset text-signal flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-bold">
            {index + 1}
          </span>
          <span className="pt-1 leading-7">{text}</span>
        </li>
      ))}
    </ol>
  );
}

function Command({ value }: { value: string }) {
  return (
    <div className="bg-inset border-line flex items-start gap-2 rounded-xl border p-3">
      <code className="min-w-0 flex-1 text-sm leading-6 break-all">{value}</code>
      <CopyButton value={value} />
    </div>
  );
}

export function GuidePage({ settings, onBack }: { settings: SettingsView; onBack: () => void }) {
  const { lang, t } = useI18n();
  const g = guideContent[lang];
  const hook = `${location.origin}${settings.hookBase}`;
  const sections = [
    ['what', g.what.title],
    ['send', g.send.title],
    ['configure', g.configure.title],
    ['read', g.read.title],
    ['replay', g.replay.title],
    ['signature', g.signature.title],
    ['colors', g.colors.title],
    ['faq', g.faq.title],
  ] as const;

  // Scrolling by hand keeps the "#guide" address, which plain anchor links would replace.
  const jump = (id: string) => document.getElementById(`guide-${id}`)?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
      <div className="reveal mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-start gap-6 p-4 md:p-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label={g.contents} className="card grid gap-1 lg:sticky lg:top-8">
          <p className="eyebrow mb-2">{g.contents}</p>
          {sections.map(([id, title]) => (
            <button key={id} type="button" className="hover:bg-raised rounded-lg px-2 py-1.5 text-left text-sm" onClick={() => jump(id)}>
              {title}
            </button>
          ))}
          <button type="button" className="btn-primary mt-3" onClick={onBack}>
            {t.backToEvents}
          </button>
        </nav>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <header>
            <h1 className="text-4xl font-semibold">{g.title}</h1>
            <p className="text-muted mt-2 text-lg">{g.lead}</p>
          </header>

          <Section id="what" title={g.what.title}>
            {g.what.text.map((text) => (
              <p key={text} className="leading-7">
                {text}
              </p>
            ))}
            <ol className="grid items-stretch gap-2 sm:grid-cols-[1fr_auto_1fr_auto_1fr]">
              {g.what.flow.flatMap((label, index) => [
                index > 0 && (
                  <li key={`arrow-${index}`} aria-hidden="true" className="text-signal flex items-center justify-center">
                    <Icon name="chevron" className="h-6 w-6 rotate-90 sm:rotate-0" />
                  </li>
                ),
                <li key={label} className="bg-raised flex items-center justify-center rounded-xl p-4 text-center font-semibold">
                  {label}
                </li>,
              ])}
            </ol>
          </Section>

          <Section id="send" title={g.send.title}>
            <p className="leading-7">{g.send.text}</p>
            <div>
              <p className="eyebrow mb-1">{g.send.yourAddress}</p>
              <AddressBar url={`${hook}/test`} />
            </div>
            {settings.publicSecret && (
              <div>
                <p className="eyebrow mb-1">{g.send.demoSecret}</p>
                <AddressBar url={settings.publicSecret} />
              </div>
            )}

            <h3 className="mt-2 text-lg font-semibold">{g.send.terminalTitle}</h3>
            <Steps items={g.send.terminalSteps} />
            <Command value={sampleCommand(`${hook}/test`)} />

            <h3 className="mt-2 text-lg font-semibold">{g.send.githubTitle}</h3>
            <Steps items={g.send.githubSteps} />
            <AddressBar url={`${hook}/github`} />

            <h3 className="mt-2 text-lg font-semibold">{g.send.otherTitle}</h3>
            <p className="leading-7">{g.send.otherText}</p>
            <dl className="bg-inset border-line divide-line divide-y rounded-xl border">
              {g.send.services.map(([service, where, secret]) => (
                <div key={service} className="grid gap-1 px-4 py-3 md:grid-cols-[1fr_1.4fr_1fr] md:gap-4">
                  <dt className="font-semibold">{service}</dt>
                  <dd className="text-sm">
                    <span className="text-muted block text-xs">{g.send.whereColumn}</span>
                    {where}
                  </dd>
                  <dd className="text-sm">
                    <span className="text-muted block text-xs">{g.send.secretColumn}</span>
                    {secret}
                  </dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="configure" title={g.configure.title}>
            <p className="leading-7">{g.configure.text}</p>
            <Steps items={g.configure.steps} />
            <a href="#receive" className="btn-primary justify-self-start">
              <Icon name="sliders" />
              {g.configure.button}
            </a>
          </Section>

          <Section id="read" title={g.read.title}>
            <p className="leading-7">{g.read.text}</p>
            <dl className="grid gap-3 sm:grid-cols-2">
              {g.read.tabs.map(([name, explanation]) => (
                <div key={name} className="bg-raised rounded-xl p-4">
                  <dt className="text-signal font-semibold">{name}</dt>
                  <dd className="mt-1 text-sm leading-6">{explanation}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="replay" title={g.replay.title}>
            <p className="leading-7">{g.replay.text}</p>
            <Steps items={g.replay.steps} />
            {settings.demo ? (
              <>
                <p className="border-warn text-warn rounded-xl border p-3 text-sm leading-6">{g.replay.demo}</p>
                <Command value={LOCAL_COMMAND} />
              </>
            ) : (
              <p className="leading-7">{g.replay.local}</p>
            )}
          </Section>

          <Section id="signature" title={g.signature.title}>
            {g.signature.text.map((text) => (
              <p key={text} className="leading-7">
                {text}
              </p>
            ))}
            <ul className="grid gap-2 sm:grid-cols-2">
              {g.signature.types.map(([name, who]) => (
                <li key={name} className="bg-raised rounded-xl px-4 py-3">
                  <span className="block font-semibold">{name}</span>
                  <span className="text-muted text-sm">{who}</span>
                </li>
              ))}
            </ul>
          </Section>

          <Section id="colors" title={g.colors.title}>
            <ul className="space-y-3">
              {g.colors.items.map(([tone, text]) => (
                <li key={tone} className="flex items-center gap-3">
                  <span className={`h-4 w-4 shrink-0 rounded-full ${toneClass[tone]}`} />
                  {text}
                </li>
              ))}
            </ul>
          </Section>

          <Section id="faq" title={g.faq.title}>
            {g.faq.items.map(([question, answer]) => (
              <details key={question} className="bg-raised rounded-xl px-4 py-3">
                <summary className="cursor-pointer font-semibold">{question}</summary>
                <p className="mt-2 leading-7">{answer}</p>
              </details>
            ))}
          </Section>
        </div>
      </div>
    </div>
  );
}
