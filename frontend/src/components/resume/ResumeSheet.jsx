export default function ResumeSheet({ profile, tailored, includeSummary = true }) {
  const personal = profile?.personal || {};
  const experience = tailored?.experience || profile?.experience || [];
  const skills = tailored?.skills || profile?.skills || [];
  const projects = (tailored?.projects || profile?.projects || []).filter((item) => item.name || item.description);

  return (
    <article id="resume-sheet" className="resume-sheet" aria-label="Resume preview">
      <header className="resume-sheet-header">
        <h1 className="resume-sheet-name">{personal.name || 'Your Name'}</h1>
        {personal.role && <div className="resume-sheet-role">{personal.role}</div>}
        <div className="resume-sheet-contact">
          {[personal.email, personal.phone, personal.location, personal.linkedin, personal.github, personal.portfolio]
            .filter(Boolean)
            .map((item, index) => (
              <span key={`${item}-${index}`}>{item}</span>
            ))}
        </div>
      </header>

      {includeSummary && (tailored?.summary || profile?.summary) && (
        <section className="resume-sheet-section">
          <h3>Professional Summary</h3>
          <p>{tailored?.summary || profile.summary}</p>
        </section>
      )}

      {skills.length > 0 && (
        <section className="resume-sheet-section">
          <h3>Core Skills</h3>
          <div className="resume-skill-line">
            {skills.map((skill, index) => (
              <span key={`${skill}-${index}`}>{skill}</span>
            ))}
          </div>
        </section>
      )}

      {experience.length > 0 && (
        <section className="resume-sheet-section">
          <h3>Experience</h3>
          {experience.map((item, index) => (
            <div className="resume-entry" key={`${item.company}-${item.role}-${index}`}>
              <div className="resume-entry-head">
                <span className="resume-entry-role">{item.role}</span>
                <span className="resume-entry-date">{item.dates}</span>
              </div>
              <div className="resume-entry-org">
                {item.company}
                {item.location ? ` · ${item.location}` : ''}
              </div>
              {item.bullets?.length > 0 && (
                <ul>
                  {item.bullets.map((bullet, bulletIndex) => bullet.trim() && <li key={`${index}-${bulletIndex}`}>{bullet}</li>)}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {projects.length > 0 && (
        <section className="resume-sheet-section">
          <h3>Selected Projects</h3>
          {projects.map((item, index) => (
            <div className="resume-project" key={`${item.name}-${index}`}>
              <div className="resume-entry-head">
                <strong>{item.name}</strong>
                {(item.stack || item.technologies) && (
                  <span className="resume-entry-date">{item.stack || item.technologies}</span>
                )}
              </div>
              <p>{item.description}</p>
            </div>
          ))}
        </section>
      )}

      {(profile?.education || []).length > 0 && (
        <section className="resume-sheet-section">
          <h3>Education</h3>
          {profile.education.map((item, index) => (
            <div className="resume-entry" key={`${item.school}-${index}`}>
              <div className="resume-entry-head">
                <span className="resume-entry-role">{item.degree}</span>
                <span className="resume-entry-date">{item.dates || item.year}</span>
              </div>
              <div className="resume-entry-org">{item.school}</div>
            </div>
          ))}
        </section>
      )}

      {(profile?.certifications || []).filter(Boolean).length > 0 && (
        <section className="resume-sheet-section">
          <h3>Certifications</h3>
          <p>{profile.certifications.filter(Boolean).join(' · ')}</p>
        </section>
      )}
    </article>
  );
}
