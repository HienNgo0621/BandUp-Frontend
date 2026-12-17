import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Icon } from '../components/ui/Icon';
import { PracticeCard } from '../components/public/PracticeCard';
import { ReadingActivityCard } from '../components/public/ReadingActivityCard';
import { ExploreSkills } from '../components/public/ExploreSkills';
import { useOptionalRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { COMMUNITY_STORIES, HALL_OF_FAME_STATS, LANDING_IMPACT, PUBLIC_FEATURES, PUBLIC_VOLUNTEERS, VOLUNTEER_OF_THE_MONTH, VOLUNTEER_OF_THE_MONTH_TOTALS } from '../data/publicContent';
import { helpArticles } from '../data/helpContent';
import { practiceItems } from '../data/practiceContent';
import { useApiRead } from '../hooks/useApiRead';
import { Button } from '../components/ui/Button';
import { Feedback } from '../components/ui/Feedback';
import type { PracticeCatalogueRepository } from '../services/domain/practiceCatalogue';
import { ApiPracticeStart } from './ApiPracticeStart';

export function PageHeading({ eyebrow, title, description, details = false }: { eyebrow?: string; title: string; description: string; details?: boolean }) {
  return <header className="public-page-heading public-page-heading-compact"><div className="public-container"><div className="public-heading-copy">{eyebrow && <span className={details ? 'public-eyebrow' : 'sr-only'}>{eyebrow}</span>}<h1>{title}</h1><p className={details ? undefined : 'sr-only'}>{description}</p></div></div></header>;
}
function SectionHeading({ title, description }: { title: string; description?: string }) {
  return <div className="public-section-heading"><h2 className="serif">{title}</h2>{description && <p>{description}</p>}</div>;
}

function CTA() {
  return <section className="public-cta"><div className="public-container public-cta-inner"><h2 className="serif">Learn together. Give back together.</h2><p>Whether you are preparing for IELTS or have time and knowledge to share, there is a place for you here.</p><div className="public-actions"><Link className="btn b1" to="/signup">Join as a student</Link><Link className="btn b4" to="/apply">Volunteer with us</Link></div></div></section>;
}

function VolunteerCard({ volunteer }: { volunteer: typeof PUBLIC_VOLUNTEERS[number] }) {
  return <Card className="volunteer-card"><span className="volunteer-avatar">{volunteer.initials}</span><h3>{volunteer.name}</h3><p>{volunteer.role}</p><span className={`volunteer-tier tier-${volunteer.tier.toLowerCase()}`}>{volunteer.tier} volunteer</span><div className="volunteer-stats"><b>{volunteer.hours}h<small>Time given</small></b><b>{volunteer.contributions}<small>Contributions</small></b></div></Card>;
}

function LandingExercises({ catalogue }: { catalogue: PracticeCatalogueRepository }) {
  const load = useCallback((signal: AbortSignal)=>catalogue.listSections({skill:'Listening',page:1},signal),[catalogue]);
  const { result, retry } = useApiRead(load);
  if (!result) return <Feedback tone="info">Loading Listening exercises…</Feedback>;
  if (!result.ok) return <><Feedback tone="error">{result.error.message}</Feedback><Button variant="outline" onClick={retry}>Try again</Button></>;
  if (!result.value.items.length) return <Card><p>No Listening exercises are currently available.</p></Card>;
  return <div className="cgrid public-exercise-grid">{result.value.items.slice(0,3).map(section=>
    <ReadingActivityCard key={section.id} skill={section.skill} title={section.title} coverUrl={section.coverUrl} questionCount={section.questionCount}>
      <ApiPracticeStart compact skill={section.skill} id={section.id} title={section.title} questionCount={section.questionCount}/>
      <Link className="btn b1" to={`/practice/listening?section=${section.id}`}>View details</Link>
    </ReadingActivityCard>)}</div>;
}

export function LandingPage() {
  const access = useOptionalRepositoryAccess();
  const apiMode = Boolean(access?.apiTransport);
  return <>
    <section className="landing-hero"><div className="public-container landing-hero-grid"><div><span className="public-pill">Free for everyone · Powered by volunteers</span><h1 className="serif">Free IELTS practice, made by a community that cares</h1><p className="landing-lead">BandUp IELTS is a non-profit project where volunteer teachers share their time and knowledge, so every learner can prepare for IELTS with confidence.</p><div className="public-actions"><Link className="btn b1" to="/signup">Join as a student</Link><Link className="btn b4" to="/apply">Volunteer with us</Link></div><p className="guest-browse">Always free. No ads. <Link to="/practice/listening">Browse exercises as a guest</Link></p></div>
      {apiMode ? <div className="landing-sample-wrap"><Card className="landing-sample"><div className="sample-meta"><span className="public-pill">Listening Practice</span></div><h2>Explore Listening exercises</h2><p>Browse the catalogue of available sections and full tests.</p><Link className="btn b4" to="/practice/listening">Browse Listening exercises <Icon name="arrow-right" size={16}/></Link></Card></div> :
        <div className="landing-sample-wrap"><Card className="landing-sample"><div className="sample-meta"><span className="public-pill">Listening · Section 1</span><span>10 questions</span></div><h2>Hotel Booking</h2><p>Complete the form while you listen to a phone booking.</p><Link className="btn b4" to="/practice/listening">Browse Listening exercises <Icon name="arrow-right" size={16}/></Link></Card><aside className="landing-feedback"><span aria-hidden="true">♡</span><div><b>Example volunteer feedback</b><span>“Great structure! Watch your linking words.”</span></div></aside></div>}
    </div></section>
    <section className="impact-strip" aria-label={apiMode?'Community statistics':'Illustrative community statistics'}><p className="public-sample-label">{apiMode?'Community totals are unavailable in API mode.':'Sample community statistics'}</p><dl className="public-container impact-grid">{LANDING_IMPACT.map(({ value, label }) => <div key={label}><dd>{apiMode?'—':value}</dd><dt>{label}</dt></div>)}</dl></section>
    <section className="public-section"><div className="public-container"><SectionHeading title="Explore free exercises" description="Look around before you join. Every exercise is free to browse. Create an account when you are ready to practise."/>
      {apiMode ? access?.practiceCatalogue && <LandingExercises catalogue={access.practiceCatalogue}/>
        : <div className="cgrid public-exercise-grid">{practiceItems.Listening.slice(0, 3).map((item) => <PracticeCard key={item.id} skill="Listening" item={item} sampleTo={`/sample/listening/${item.id}`} onPractice={() => window.dispatchEvent(new CustomEvent('guest-lock', { detail: { title: item.title, verb: 'start this exercise' } }))} />)}</div>}
      <div className="public-link-row"><ExploreSkills/></div></div></section>
    <section className="public-section"><div className="public-container"><SectionHeading title="Everything you need to prepare, at no cost" description="Tools built by teachers and learners, for learners."/><div className="public-card-grid">{PUBLIC_FEATURES.map((feature) => <Card key={feature.title} className="feature-card"><span className="feature-mark">✦</span><h3>{feature.title}</h3><p>{feature.description}</p></Card>)}</div></div></section>
    <section className="public-section public-section-soft"><div className="public-container"><SectionHeading title="How it works" description="Three steps from your first exercise to exam day."/><div className="public-card-grid three">{[['Join as a student', 'Create a free learner account and tell us your target band and exam date.'], ['Practise and ask for feedback', 'Work through exercises and mock tests, then send Writing and Speaking to a volunteer.'], ['Learn, then give back', 'Use the feedback to improve. Once you reach your goal, consider volunteering for the next learner.']].map(([title, description], index) => <Card key={title} className="feature-card"><span className="step-number">{index + 1}</span><h3>{title}</h3><p>{description}</p></Card>)}</div></div></section>
    <section className="public-section"><div className="public-container"><SectionHeading title="Meet our volunteers" description={apiMode?undefined:'Example volunteer profiles from the design reference.'}/>{apiMode ? <Card><p>Volunteer profiles are unavailable in API mode.</p></Card> : <div className="volunteer-grid">{PUBLIC_VOLUNTEERS.slice(0, 3).map((volunteer) => <VolunteerCard key={volunteer.name} volunteer={volunteer} />)}</div>}<p className="public-link-row"><Link to="/about">See the whole Hall of Fame →</Link></p></div></section>
    <section className="public-section"><div className="public-container"><SectionHeading title="Community stories" description={apiMode?undefined:'Illustrative learner and volunteer stories from the design reference.'}/>{apiMode ? <Card><p>Community stories are unavailable in API mode.</p></Card> : <div className="public-card-grid three">{COMMUNITY_STORIES.map((story) => <Card as="figure" key={story.name} className="story-card"><blockquote>“{story.quote}”</blockquote><figcaption><b>{story.name}</b><span>{story.role}</span></figcaption></Card>)}</div>}</div></section>
    <section className="public-section public-section-soft"><div className="public-container"><SectionHeading title="Frequently asked questions"/><div className="help-list">{helpArticles.filter((article) => article.category === 'General').slice(0, 4).map((article) => <details className="help-row" key={article.question}><summary><span>{article.question}</span><b>＋</b></summary><p>{article.answer}</p></details>)}</div><p className="public-link-row"><Link to="/faq">See all questions →</Link></p></div></section>
    <CTA />
  </>;
}

export function AboutPage() {
  const apiMode = Boolean(useOptionalRepositoryAccess()?.apiTransport);
  const values = [
    { icon: 'sparkles', title: 'Free, always', description: 'No payments, no ads and no hidden costs for learners or volunteers.' },
    { icon: 'users', title: 'Community-powered', description: 'Built and kept alive by people who want to help.' },
    { icon: 'pen-line', title: 'Honest feedback', description: 'Clear, kind corrections that teach you what to do next.' },
    { icon: 'shield-check', title: 'Open to all', description: 'Any learner, anywhere, on any device.' },
  ] as const;
  return <div className="about-experience public-container">
    <section className="about-story-card" aria-labelledby="about-story-title">
      <div className="about-story-copy"><h1 id="about-story-title">Our story</h1><p>BandUp IELTS is designed around a simple idea: motivated learners deserve access to helpful practice and feedback, regardless of their budget.</p><p>Our goal is to bring learners and volunteer teachers together to share practice materials, review Writing and Speaking, and make IELTS preparation more accessible.</p></div>
      <aside className="about-mission"><span className="about-mission-icon"><Icon name="book-open" size={28}/></span><strong>Free IELTS preparation, for everyone.</strong><p>A good score should depend on effort and support, not on how much someone can afford to spend.</p><Link className="about-mission-link" to="/signup">Join our community <Icon name="arrow-right" size={17}/></Link></aside>
    </section>
    <section className="about-section" aria-labelledby="about-values-title"><h2 id="about-values-title">What we stand for</h2><div className="about-values">{values.map(value=><Card key={value.title} className="about-value-card"><span className="about-value-icon"><Icon name={value.icon} size={22}/></span><h3>{value.title}</h3><p>{value.description}</p></Card>)}</div></section>
    <section className="about-section" aria-labelledby="about-help-title"><h2 id="about-help-title">Ways to help</h2><div className="about-help-grid">{[
      ['Volunteer as a teacher','Help learners with Writing and Speaking.','/apply','Apply to volunteer'],
      ['Share an exercise','Suggest passages, recordings or vocabulary decks.','/contact','Send a suggestion'],
      ['Spread the word','Invite a friend preparing for IELTS.','/signup','Invite a learner'],
    ].map(([title,description,to,label])=><Card key={title} className="about-help-card"><h3>{title}</h3><p>{description}</p><Link className="btn b4" to={to}>{label}<Icon name="arrow-right" size={16}/></Link></Card>)}</div></section>
    <section className="about-section" aria-labelledby="about-volunteers-title"><div className="about-section-heading"><h2 id="about-volunteers-title">Volunteer Hall of Fame</h2>{!apiMode&&<span className="about-example-label">Sample content</span>}</div><p className="about-section-note">{apiMode?'Volunteer activity is unavailable in API mode.':'These profiles and figures come from the design reference. Actual volunteer activity is not connected yet.'}</p>
      <dl className="impact-grid volunteer-impact">{HALL_OF_FAME_STATS.map(({value,label})=><div key={label}><dd>{apiMode?'—':value}</dd><dt>{label}</dt></div>)}</dl>
      {apiMode ? <><Card className="volunteer-of-month"><h3>Volunteer of the month</h3><p>Recognition data is unavailable in API mode.</p></Card>
        <details className="about-volunteer-details"><summary>View volunteer profiles and contributors</summary><h3>Top contributors this month</h3><p>Volunteer profiles and contribution totals are unavailable in API mode.</p></details></> : <>
      <Card className="volunteer-of-month"><div><span className="volunteer-avatar">{VOLUNTEER_OF_THE_MONTH_TOTALS.initials}</span><span className="volunteer-tier tier-platinum">Volunteer of the month · example</span></div><div><h3>{VOLUNTEER_OF_THE_MONTH_TOTALS.name}</h3><p>{VOLUNTEER_OF_THE_MONTH_TOTALS.role} · {VOLUNTEER_OF_THE_MONTH.month}</p><blockquote>“{VOLUNTEER_OF_THE_MONTH.quote}”</blockquote><b>{VOLUNTEER_OF_THE_MONTH_TOTALS.hours} hours given · {VOLUNTEER_OF_THE_MONTH_TOTALS.tasks} tasks reviewed</b></div></Card>
      <details className="about-volunteer-details"><summary>View sample volunteer profiles and contributors</summary><div className="volunteer-grid">{PUBLIC_VOLUNTEERS.map(volunteer=><VolunteerCard key={volunteer.name} volunteer={volunteer}/>)}</div><h3>Top contributors this month · example</h3><ol className="top-contributors card">{[...PUBLIC_VOLUNTEERS].sort((a,b)=>b.hours-a.hours).slice(0,5).map((volunteer,index)=><li key={volunteer.name}><span className="contributor-rank">{index+1}</span><span className="contributor-initials">{volunteer.initials}</span><span className="contributor-name">{volunteer.name}</span><b>{volunteer.hours}h</b></li>)}</ol></details>
      </>}
    </section>
  </div>;
}

export { ContactPage } from './ContactPage';

export function HelpCenterPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const categories = ['All', ...new Set(helpArticles.map((article) => article.category))];
  const filtered = helpArticles.filter(({ question, answer, category: articleCategory }) =>
    (category === 'All' || articleCategory === category) && `${question} ${answer}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return <><PageHeading title="Help Center" description="Search answers or browse by topic."/><section className="public-section"><div className="public-container help-content"><label className="help-search">Search help topics<input className="inp" type="search" value={search} placeholder="Try “start an exercise”" onChange={(event) => setSearch(event.target.value)} /></label><div className="help-categories" role="group" aria-label="Filter help by category">{categories.map((item) => <button key={item} className={`help-category${item === category ? ' is-active' : ''}`} type="button" aria-pressed={item === category} onClick={() => setCategory(item)}>{item}</button>)}</div><div className="help-list" aria-live="polite">{filtered.map(({ category: articleCategory, question, answer }) => <details className="help-row" key={question}><summary><span><small>{articleCategory}</small>{question}</span><b aria-hidden="true">＋</b></summary><p>{answer}</p></details>)}{filtered.length === 0 && <div className="empty" role="status">No answers match. Try another word or topic.</div>}</div><Card className="help-contact"><div><b>Still need help?</b><p>Send us a message from the contact page.</p></div><Link className="btn b3" to="/contact">Contact us</Link></Card></div></section></>;
}
