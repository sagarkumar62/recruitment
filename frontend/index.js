// App State
let jobsList = [];
let activeJob = null;
let rankedShortlist = [];
let currentDrawerTab = 'eval';
let currentCandidateDetails = null;
let isOfflineMode = false;

// DOM Elements
const tabDashboard = document.getElementById('tab-content-dashboard');
const tabRanker = document.getElementById('tab-content-ranker');
const navDashboard = document.getElementById('nav-dashboard');
const navRanker = document.getElementById('nav-ranker');
const pageTitle = document.getElementById('page-title');
const pageSubtitle = document.getElementById('page-subtitle');
const btnNewJob = document.getElementById('btn-new-job');
const jobGrid = document.getElementById('job-grid');
const detailDrawer = document.getElementById('detail-drawer');

// Sliders and Weights
const sliderRole = document.getElementById('slider-weight-role');
const sliderSkills = document.getElementById('slider-weight-skills');
const sliderExp = document.getElementById('slider-weight-experience');
const sliderBehav = document.getElementById('slider-weight-behavioral');

const lblRole = document.getElementById('lbl-weight-role');
const lblSkills = document.getElementById('lbl-weight-skills');
const lblExp = document.getElementById('lbl-weight-experience');
const lblBehav = document.getElementById('lbl-weight-behavioral');
const weightsTotal = document.getElementById('weights-total');
const btnReRank = document.getElementById('btn-re-rank');
const chkOpenToWork = document.getElementById('chk-open-to-work');

// Default Mock Jobs for Offline Mode Sourcing
const OFFLINE_DEFAULT_JOBS = [
  {
    "id": "job_001",
    "title": "Senior Backend Engineer",
    "required_skills": ["python", "sql", "spark", "airflow"],
    "preferred_skills": ["aws", "kubernetes", "ml", "milvus"],
    "min_experience": 5.0,
    "max_salary": 35.0,
    "max_notice_period": 60,
    "work_mode": "remote",
    "location": "India",
    "description": "We are looking for a Senior Backend Engineer to build streaming data pipelines and support our machine learning deployment. Experience with Python, Apache Spark, Airflow, and database design is essential."
  },
  {
    "id": "job_002",
    "title": "Operations Manager",
    "required_skills": ["project management", "marketing", "excel"],
    "preferred_skills": ["react", "gcp", "photoshop"],
    "min_experience": 8.0,
    "max_salary": 15.0,
    "max_notice_period": 90,
    "work_mode": "hybrid",
    "location": "Chennai",
    "description": "Looking for an experienced Operations Manager to lead support and fulfillment teams. Must be comfortable managing KPIs, organizing training, and coordinating with product teams."
  },
  {
    "id": "job_003",
    "title": "Frontend Engineer",
    "required_skills": ["react", "javascript", "typescript"],
    "preferred_skills": ["redux", "tailwind", "graphql", "node.js"],
    "min_experience": 3.0,
    "max_salary": 20.0,
    "max_notice_period": 30,
    "work_mode": "flexible",
    "location": "Delhi",
    "description": "Seeking a frontend developer to craft responsive web portals. Expert React skill is required, along with a deep eye for design aesthetics."
  }
];

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  initSystemMode();
});

function setupEventListeners() {
  // Navigation Tabs
  navDashboard.addEventListener('click', () => switchTab('dashboard'));
  navRanker.addEventListener('click', () => {
    if (activeJob) switchTab('ranker');
  });

  // New Job Modal
  btnNewJob.addEventListener('click', openNewJobModal);

  // Sliders Change
  const sliders = [sliderRole, sliderSkills, sliderExp, sliderBehav];
  sliders.forEach(slider => {
    slider.addEventListener('input', validateWeights);
  });

  // Re-rank trigger
  btnReRank.addEventListener('click', () => {
    if (activeJob) {
      rankCandidatesForJob(activeJob);
    }
  });

  // Open to Work filter
  chkOpenToWork.addEventListener('change', () => {
    renderCandidates(rankedShortlist);
  });
}

// Check if Backend is available, otherwise switch to Offline Mode
async function initSystemMode() {
  const statCount = document.getElementById('stat-cand-count');
  const statProgress = document.querySelector('.stat-progress-fill');
  const statDesc = document.querySelector('.stat-desc');

  try {
    const res = await fetch('/api/jobs');
    if (res.ok) {
      isOfflineMode = false;
      console.log("Connected to Redrob AI Sourcing Backend server.");
      statCount.textContent = "100,000";
      statProgress.style.background = "linear-gradient(90deg, #10b981, #6366f1)";
      statDesc.textContent = "Online Sourcing Server Active";
      
      const data = await res.json();
      jobsList = data;
      renderJobs(data);
      document.getElementById('stat-active-roles').textContent = data.length;
    } else {
      throw new Error();
    }
  } catch (err) {
    // FALLBACK TO OFFLINE MODE
    isOfflineMode = true;
    console.warn("Backend server offline. Running in client-side Offline Mode.");
    
    // Check if client-side candidates subset is loaded
    const candAvailable = window.OFFLINE_CANDIDATES && window.OFFLINE_CANDIDATES.length > 0;
    
    statCount.textContent = candAvailable ? "1,000 (Offline Mode)" : "0 (No Local DB)";
    statProgress.style.background = "linear-gradient(90deg, #f59e0b, #ef4444)";
    statDesc.textContent = candAvailable ? "Offline Mode (Local Subset Active)" : "Offline Mode (Local database missing)";
    
    // Load cached default jobs
    const savedJobs = localStorage.getItem('redrob_offline_jobs');
    if (savedJobs) {
      jobsList = JSON.parse(savedJobs);
    } else {
      jobsList = [...OFFLINE_DEFAULT_JOBS];
      localStorage.setItem('redrob_offline_jobs', JSON.stringify(jobsList));
    }
    
    renderJobs(jobsList);
    document.getElementById('stat-active-roles').textContent = jobsList.length;

    if (!candAvailable) {
      alert("⚠️ Warning: Client-side JS database 'candidates_subset.js' is missing. Candidates cannot be ranked offline. Please run the server or rebuild the client database.");
    }
  }
}

// Switch dashboard tabs
function switchTab(tabId) {
  if (tabId === 'dashboard') {
    tabDashboard.classList.add('active');
    tabRanker.classList.remove('active');
    navDashboard.classList.add('active');
    navRanker.classList.remove('active');
    pageTitle.textContent = "Hiring Dashboard";
    pageSubtitle.textContent = "Select an open position or define a custom search to begin discovery.";
  } else if (tabId === 'ranker') {
    tabDashboard.classList.remove('active');
    tabRanker.classList.add('active');
    navDashboard.classList.remove('active');
    navRanker.classList.add('active');
    pageTitle.textContent = "Candidate Discovery Engine";
    pageSubtitle.textContent = isOfflineMode 
      ? "Sourcing candidates locally using client-side 1,000 candidate database."
      : "Detailed AI-powered ranking and signal matching for the selected position.";
  }
}

// Fetch Preloaded Jobs
async function fetchJobs() {
  if (isOfflineMode) {
    renderJobs(jobsList);
  } else {
    try {
      const res = await fetch('/api/jobs');
      const data = await res.json();
      jobsList = data;
      renderJobs(data);
      document.getElementById('stat-active-roles').textContent = data.length;
    } catch (err) {
      console.error("Error fetching jobs:", err);
    }
  }
}

// Render Jobs Grid
function renderJobs(jobs) {
  jobGrid.innerHTML = '';
  
  jobs.forEach(job => {
    const card = document.createElement('div');
    card.className = 'glass-card job-card';
    
    const reqSkillsTags = job.required_skills.map(s => `<span class="tag tag-primary">${s}</span>`).join('');
    const prefSkillsTags = job.preferred_skills.map(s => `<span class="tag tag-accent">${s}</span>`).join('');
    
    card.innerHTML = `
      <div class="job-card-header">
        <h3>${job.title}</h3>
        <span class="job-id-lbl">${job.id.toUpperCase()}</span>
      </div>
      <p class="job-card-desc">${job.description || 'No description provided.'}</p>
      
      <div class="job-card-meta">
        <div class="meta-field">
          <span class="lbl">Experience</span>
          <span class="val">${job.min_experience}+ Years</span>
        </div>
        <div class="meta-field">
          <span class="lbl">Work Mode</span>
          <span class="val">${job.work_mode.charAt(0).toUpperCase() + job.work_mode.slice(1)}</span>
        </div>
      </div>
      
      <div class="job-card-skills">
        <h4>Must-Have Skills</h4>
        <div class="tag-group mb-3">${reqSkillsTags || '<span class="text-secondary">None</span>'}</div>
        <h4 class="mt-4">Preferred</h4>
        <div class="tag-group">${prefSkillsTags || '<span class="text-secondary">None</span>'}</div>
      </div>
      
      <div class="job-card-actions">
        <button class="btn btn-primary w-full" onclick="selectJobAndRank('${job.id}')">
          Rank Matching Candidates
        </button>
      </div>
    `;
    jobGrid.appendChild(card);
  });
}

// Weight sliders validator
function validateWeights() {
  const vRole = parseInt(sliderRole.value);
  const vSkills = parseInt(sliderSkills.value);
  const vExp = parseInt(sliderExp.value);
  const vBehav = parseInt(sliderBehav.value);

  lblRole.textContent = `${vRole}%`;
  lblSkills.textContent = `${vSkills}%`;
  lblExp.textContent = `${vExp}%`;
  lblBehav.textContent = `${vBehav}%`;

  const total = vRole + vSkills + vExp + vBehav;
  weightsTotal.textContent = `${total}%`;

  if (total === 100) {
    weightsTotal.className = 'total-ok';
    btnReRank.disabled = false;
  } else {
    weightsTotal.className = 'total-err';
    btnReRank.disabled = true;
  }
}

// Trigger Ranking Sourcing API
async function selectJobAndRank(jobId) {
  const job = jobsList.find(j => j.id === jobId);
  if (!job) return;

  activeJob = job;
  navRanker.removeAttribute('disabled');
  
  // Populate Job Spec Card in Ranker Tab
  document.getElementById('ranker-job-title').textContent = job.title;
  document.getElementById('ranker-job-exp').textContent = `${job.min_experience}+ Years`;
  document.getElementById('ranker-job-loc').textContent = job.location ? `${job.work_mode.charAt(0).toUpperCase() + job.work_mode.slice(1)} (${job.location})` : job.work_mode.charAt(0).toUpperCase() + job.work_mode.slice(1);
  document.getElementById('ranker-job-salary').textContent = job.max_salary ? `${job.max_salary} LPA Cap` : 'No Budget Cap';
  
  const reqSkillsTags = job.required_skills.map(s => `<span class="tag tag-primary">${s}</span>`).join('');
  const prefSkillsTags = job.preferred_skills.map(s => `<span class="tag tag-accent">${s}</span>`).join('');
  document.getElementById('ranker-job-req-skills').innerHTML = reqSkillsTags || 'None';
  document.getElementById('ranker-job-pref-skills').innerHTML = prefSkillsTags || 'None';

  // Navigate to Ranker Pane
  switchTab('ranker');
  
  // Trigger initial ranking
  rankCandidatesForJob(job);
}

// Run Sourcing Discovery Search
async function rankCandidatesForJob(job) {
  const candidatesListEl = document.getElementById('candidates-list');
  candidatesListEl.innerHTML = `
    <div class="candidates-empty-state">
      <div class="pulse-loader"></div>
      <h3 class="mt-4">${isOfflineMode ? 'Scoping local candidate database...' : 'Scanning 100,000 Candidate Records...'}</h3>
      <p>Building scoring matrix, matching skill weights, and computing behavioral signals.</p>
    </div>
  `;

  const wRole = parseInt(sliderRole.value) / 100;
  const wSkills = parseInt(sliderSkills.value) / 100;
  const wExp = parseInt(sliderExp.value) / 100;
  const wBehav = parseInt(sliderBehav.value) / 100;

  const requestBody = {
    title: job.title,
    required_skills: job.required_skills,
    preferred_skills: job.preferred_skills,
    min_experience: job.min_experience,
    max_salary: job.max_salary,
    max_notice_period: job.max_notice_period,
    work_mode: job.work_mode,
    location: job.location,
    weights: {
      role_fit: wRole,
      skills_fit: wSkills,
      experience_fit: wExp,
      behavioral_fit: wBehav
    }
  };

  // Switch between Offline client-side ranking or Online Server ranking
  if (isOfflineMode) {
    setTimeout(() => {
      try {
        const shortlist = rankCandidatesOffline(requestBody);
        rankedShortlist = shortlist;
        renderCandidates(shortlist);
      } catch (err) {
        console.error("Offline ranking error:", err);
        candidatesListEl.innerHTML = `
          <div class="candidates-empty-state">
            <div class="empty-icon">❌</div>
            <h3>Local Ranking Error</h3>
            <p>Make sure "candidates_subset.js" is in the same folder and loaded.</p>
          </div>
        `;
      }
    }, 400); // Small timeout to show loader
  } else {
    try {
      const res = await fetch('/api/rank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      
      if (!res.ok) throw new Error("Ranking failed");
      
      const candidates = await res.json();
      rankedShortlist = candidates;
      renderCandidates(candidates);
    } catch (err) {
      console.error("Error ranking candidates:", err);
      candidatesListEl.innerHTML = `
        <div class="candidates-empty-state">
          <div class="empty-icon">❌</div>
          <h3>Ranking Server Error</h3>
          <p>Could not process candidate database. Check backend logs for details.</p>
        </div>
      `;
    }
  }
}

// Render candidates list cards
function renderCandidates(candidates) {
  const candidatesListEl = document.getElementById('candidates-list');
  const resultsCountEl = document.getElementById('results-count');
  
  let filtered = [...candidates];
  if (chkOpenToWork.checked) {
    filtered = filtered.filter(c => c.signals.open_to_work);
  }

  resultsCountEl.textContent = `${filtered.length} Matches`;

  if (filtered.length === 0) {
    candidatesListEl.innerHTML = `
      <div class="candidates-empty-state">
        <div class="empty-icon">🤷</div>
        <h3>No Candidates Match Filter Criteria</h3>
        <p>Try unchecking the filters or adjusting weight criteria.</p>
      </div>
    `;
    return;
  }

  candidatesListEl.innerHTML = '';
  filtered.forEach((cand, idx) => {
    const card = document.createElement('div');
    card.className = 'glass-card candidate-card';
    
    const reqMatches = cand.matched_skills.map(s => `<span class="tag tag-primary">${s}</span>`).join('');
    const prefMatches = cand.matched_pref_skills.map(s => `<span class="tag tag-accent">${s}</span>`).join('');
    
    // Highlight alerts
    let alertTags = '';
    cand.alerts.forEach(alert => {
      const severityClass = alert.severity === 'high' ? '' : 'alert-badge-warning';
      alertTags += `<span class="alert-badge ${severityClass}">${alert.type.toUpperCase()}: ${alert.message.split('exceeds')[0]}</span>`;
    });

    const openToWorkBadge = cand.signals.open_to_work ? `<span class="open-to-work-pill">Open To Work</span>` : '';

    card.innerHTML = `
      <div class="cand-rank">#${idx + 1}</div>
      <div class="cand-metric">
        <div class="score-badge-box">${Math.round(cand.final_score)}%</div>
      </div>
      <div class="cand-main-info">
        <div class="cand-name-row">
          <h3>${cand.name}</h3>
          ${openToWorkBadge}
          ${alertTags}
        </div>
        <div class="cand-headline-lbl">${cand.headline}</div>
        <div class="cand-meta-row">
          <span>📍 ${cand.location}</span>
          <span>💼 ${cand.years_of_experience} Yrs Exp</span>
          <span>⚙️ Pref: ${cand.signals.work_mode}</span>
        </div>
        <div class="tag-group mt-2">
          ${reqMatches}
          ${prefMatches}
        </div>
      </div>
      <div class="cand-actions-box">
        <span class="cand-salary-info">Expected: ${cand.signals.expected_salary}</span>
        <span class="cand-notice-info">Notice: ${cand.signals.notice_period} Days</span>
        <button class="btn btn-secondary w-full mt-4" onclick="openCandidateDrawer('${cand.candidate_id}', ${cand.final_score})">
          Review Profile
        </button>
      </div>
    `;
    candidatesListEl.appendChild(card);
  });
}

// Slide drawer and load full details
async function openCandidateDrawer(candidateId, score) {
  detailDrawer.classList.add('active');
  
  // Set placeholder loading states
  document.getElementById('cand-name').textContent = "Loading candidate profile...";
  document.getElementById('cand-headline').textContent = "Seeking record from candidates database...";
  document.getElementById('cand-avatar-initials').textContent = "--";
  document.getElementById('cand-location').textContent = "...";
  document.getElementById('cand-exp-years').textContent = "...";
  document.getElementById('cand-score-pct').textContent = "0%";
  document.getElementById('score-circle-fill').setAttribute('stroke-dasharray', '0, 100');
  
  // Switch to Offline details or Server seek details
  if (isOfflineMode) {
    const candidateData = (window.OFFLINE_CANDIDATES || []).find(c => c.candidate_id === candidateId);
    if (candidateData) {
      currentCandidateDetails = candidateData;
      const shortlistMatch = rankedShortlist.find(c => c.candidate_id === candidateId);
      populateDrawer(candidateData, shortlistMatch, score);
    } else {
      document.getElementById('cand-name').textContent = "Candidate Not Found Offline";
    }
  } else {
    try {
      const res = await fetch(`/api/candidate/${candidateId}`);
      if (!res.ok) throw new Error("Could not load details");
      const candidateData = await res.json();
      
      currentCandidateDetails = candidateData;
      const shortlistMatch = rankedShortlist.find(c => c.candidate_id === candidateId);
      populateDrawer(candidateData, shortlistMatch, score);
    } catch (err) {
      console.error("Error loading candidate profile details:", err);
      document.getElementById('cand-name').textContent = "Error Loading Profile";
    }
  }
}

// Close detail drawer
function closeDrawer() {
  detailDrawer.classList.remove('active');
}

// Populate slide-over details
function populateDrawer(data, matchInfo, score) {
  const profile = data.profile;
  document.getElementById('cand-name').textContent = profile.anonymized_name;
  document.getElementById('cand-headline').textContent = profile.headline;
  
  const names = profile.anonymized_name.split(' ');
  const initials = names.map(n => n.charAt(0)).join('').toUpperCase();
  document.getElementById('cand-avatar-initials').textContent = initials || 'CD';
  
  document.getElementById('cand-location').textContent = `📍 ${profile.location}, ${profile.country.toUpperCase()}`;
  document.getElementById('cand-exp-years').textContent = `💼 ${profile.years_of_experience} Years Experience`;
  
  const roundedScore = Math.round(score);
  document.getElementById('cand-score-pct').textContent = `${roundedScore}%`;
  document.getElementById('score-circle-fill').setAttribute('stroke-dasharray', `${roundedScore}, 100`);

  // Switch to default tab
  switchDrawerTab('eval');
  
  // 1. AI EVALUATION PANELS
  if (matchInfo) {
    document.getElementById('eval-justification').textContent = matchInfo.justification;
    
    // Alerts
    const alertsContainer = document.getElementById('eval-alerts-container');
    const alertsList = document.getElementById('eval-alerts-list');
    
    if (matchInfo.alerts && matchInfo.alerts.length > 0) {
      alertsContainer.style.display = 'block';
      alertsList.innerHTML = matchInfo.alerts.map(a => `<li>${a.message}</li>`).join('');
    } else {
      alertsContainer.style.display = 'none';
    }
    
    // Questions
    const questionsList = document.getElementById('eval-questions-list');
    questionsList.innerHTML = matchInfo.questions.map(q => `<li>${q}</li>`).join('');
  }

  // 2. CAREER TIMELINE
  const timelineEl = document.getElementById('cand-timeline');
  if (data.career_history && data.career_history.length > 0) {
    timelineEl.innerHTML = data.career_history.map(c => {
      const dates = `${c.start_date} to ${c.is_current ? 'Present' : c.end_date}`;
      return `
        <div class="timeline-item">
          <div class="timeline-header">
            <div>
              <h4>${c.title}</h4>
              <span class="timeline-comp">${c.company} • ${c.industry}</span>
            </div>
            <span class="timeline-dates">${dates} (${c.duration_months} mos)</span>
          </div>
          <p class="timeline-desc">${c.description || 'No role description provided.'}</p>
        </div>
      `;
    }).join('');
  } else {
    timelineEl.innerHTML = '<p class="text-secondary">No employment history recorded.</p>';
  }

  // 3. SKILLS AND EDUCATION
  const skillsContainer = document.getElementById('cand-skills-list');
  if (data.skills && data.skills.length > 0) {
    const sortedSkills = [...data.skills].sort((a, b) => b.endorsements - a.endorsements);
    skillsContainer.innerHTML = sortedSkills.map(s => {
      let width = 30; // Beginner default
      if (s.proficiency === 'expert') width = 100;
      else if (s.proficiency === 'advanced') width = 80;
      else if (s.proficiency === 'intermediate') width = 60;
      
      const durationText = s.duration_months ? ` • ${s.duration_months} mos` : '';
      return `
        <div class="skill-bar-group">
          <div class="skill-bar-lbl">
            <span>${s.name.toUpperCase()} <span class="badge" style="font-size: 0.65rem">${s.proficiency}</span></span>
            <span class="endo">👍 ${s.endorsements} endorsements${durationText}</span>
          </div>
          <div class="skill-bar-track">
            <div class="skill-bar-fill" style="width: ${width}%"></div>
          </div>
        </div>
      `;
    }).join('');
  } else {
    skillsContainer.innerHTML = '<p class="text-secondary">No technical skills declared.</p>';
  }

  // Education
  const eduContainer = document.getElementById('cand-education-list');
  if (data.education && data.education.length > 0) {
    eduContainer.innerHTML = data.education.map(e => `
      <div class="edu-card">
        <h4>${e.degree} in ${e.field_of_study}</h4>
        <div class="edu-field">${e.institution}</div>
        <div class="edu-meta">
          <span>📅 Class of ${e.end_year}</span>
          <span>Grade: ${e.grade || 'N/A'}</span>
          <span class="edu-tier">${e.tier.toUpperCase().replace('_', ' ')}</span>
        </div>
      </div>
    `).join('');
  } else {
    eduContainer.innerHTML = '<p class="text-secondary">No academic records declared.</p>';
  }

  // 4. SIGNALS & METRICS
  const signals = data.redrob_signals || {};
  document.getElementById('signal-open-to-work').textContent = signals.open_to_work_flag ? "Active (Open to work)" : "Inactive (Passive)";
  document.getElementById('signal-expected-salary').textContent = signals.expected_salary_range_inr_lpa ? `${signals.expected_salary_range_inr_lpa.min}-${signals.expected_salary_range_inr_lpa.max} LPA` : "Not Stated";
  document.getElementById('signal-notice-period').textContent = signals.notice_period_days !== undefined ? `${signals.notice_period_days} Days` : "Immediate";
  document.getElementById('signal-work-mode').textContent = signals.preferred_work_mode ? signals.preferred_work_mode.charAt(0).toUpperCase() + signals.preferred_work_mode.slice(1) : "Remote";
  
  const respHours = signals.avg_response_time_hours;
  const respRate = Math.round(signals.recruiter_response_rate * 100);
  document.getElementById('signal-responsiveness').textContent = `${respRate}% rate / ${respHours} hrs`;
  
  const hasLinkedin = signals.linkedin_connected ? "LinkedIn Connected" : "Not Linked";
  document.getElementById('signal-social').textContent = hasLinkedin;

  // Breakdown values
  document.getElementById('score-profile-completeness').textContent = `${signals.profile_completeness_score}%`;
  document.getElementById('score-response-rate').textContent = `${respRate}%`;
  document.getElementById('score-interview-completion').textContent = `${Math.round(signals.interview_completion_rate * 100)}%`;
  
  const githubScore = signals.github_activity_score;
  document.getElementById('score-github').textContent = githubScore >= 0 ? `${githubScore} / 100` : "No GitHub Linked";
}

// Drawer Tabs control
function switchDrawerTab(tabId) {
  currentDrawerTab = tabId;
  
  const tabs = ['eval', 'history', 'skills', 'signals'];
  tabs.forEach(t => {
    document.getElementById(`drawer-tab-${t}`).classList.remove('active');
    document.getElementById(`drawer-pane-${t}`).classList.remove('active');
  });

  document.getElementById(`drawer-tab-${tabId}`).classList.add('active');
  document.getElementById(`drawer-pane-${tabId}`).classList.add('active');
}

// Modal open/close controls
function openNewJobModal() {
  document.getElementById('new-job-modal').classList.add('active');
}

function closeNewJobModal() {
  document.getElementById('new-job-modal').classList.remove('active');
  document.getElementById('new-job-form').reset();
}

// Submit a new role search profile
async function submitNewJob(e) {
  e.preventDefault();
  
  const title = document.getElementById('job-title-input').value;
  const min_experience = document.getElementById('job-exp-input').value;
  const max_salary = document.getElementById('job-salary-input').value;
  const work_mode = document.getElementById('job-mode-input').value;
  const location = document.getElementById('job-loc-input').value;
  const max_notice_period = document.getElementById('job-notice-input').value;
  
  const required_skills = document.getElementById('job-req-skills-input').value.split(',').map(s => s.trim().toLowerCase()).filter(s => s);
  const preferred_skills = document.getElementById('job-pref-skills-input').value.split(',').map(s => s.trim().toLowerCase()).filter(s => s);
  const description = document.getElementById('job-desc-input').value;

  const newJob = {
    id: `job_${jobsList.length + 1:03d}`,
    title,
    min_experience: parseFloat(min_experience),
    max_salary: max_salary ? parseFloat(max_salary) : null,
    work_mode,
    location,
    max_notice_period: max_notice_period ? parseInt(max_notice_period) : null,
    required_skills,
    preferred_skills,
    description
  };

  if (isOfflineMode) {
    jobsList.push(newJob);
    localStorage.setItem('redrob_offline_jobs', JSON.stringify(jobsList));
    closeNewJobModal();
    renderJobs(jobsList);
  } else {
    try {
      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newJob)
      });
      
      if (!res.ok) throw new Error("Could not create job role");
      
      closeNewJobModal();
      fetchJobs();
    } catch (err) {
      alert("Error creating search profile: " + err.message);
    }
  }
}

// ==========================================
// CLIENT-SIDE OFFLINE RANKING ALGORITHM
// ==========================================

function getSynonyms(title) {
  title = title.toLowerCase();
  const syns = [title];
  if (title.includes("software") || title.includes("engineer") || title.includes("developer")) {
    syns.push("software engineer", "software developer", "coder", "programmer", "technical lead", "tech lead");
  }
  if (title.includes("backend") || title.includes("back-end") || title.includes("back end")) {
    syns.push("backend engineer", "backend developer", "python developer", "java developer", "node developer", "node.js developer", "go developer", "data engineer");
  }
  if (title.includes("frontend") || title.includes("front-end") || title.includes("front end")) {
    syns.push("frontend engineer", "frontend developer", "react developer", "ui engineer", "javascript developer", "angular developer");
  }
  if (title.includes("fullstack") || title.includes("full-stack") || title.includes("full stack")) {
    syns.push("fullstack engineer", "fullstack developer", "software engineer", "frontend developer", "backend developer");
  }
  if (title.includes("data scientist") || title.includes("data science") || title.includes("ml") || title.includes("machine learning")) {
    syns.push("data scientist", "machine learning engineer", "ml engineer", "ai engineer", "data analyst", "quantitative analyst");
  }
  if (title.includes("data engineer")) {
    syns.push("data engineer", "etl developer", "database engineer", "data architect", "backend engineer");
  }
  if (title.includes("marketing")) {
    syns.push("marketing manager", "marketing lead", "growth marketer", "marketing specialist", "digital marketing manager", "seo analyst");
  }
  if (title.includes("product manager") || title.includes("pm")) {
    syns.push("product manager", "pm", "technical product manager", "associate product manager", "product owner");
  }
  if (title.includes("operations") || title.includes("ops")) {
    syns.push("operations manager", "operations lead", "ops manager", "business operations", "ops specialist", "chief operating officer");
  }
  if (title.includes("hr") || title.includes("human resources") || title.includes("recruiter") || title.includes("people ops")) {
    syns.push("hr manager", "hr partner", "recruiter", "talent acquisition", "human resources manager", "people operations");
  }
  if (title.includes("accountant") || title.includes("accounting") || title.includes("finance")) {
    syns.push("accountant", "senior accountant", "finance manager", "bookkeeper", "chartered accountant");
  }
  return [...new Set(syns)];
}

function rankCandidatesOffline(jobReqs) {
  const targetTitle = jobReqs.title.toLowerCase();
  const reqSkills = jobReqs.required_skills.map(s => s.toLowerCase());
  const prefSkills = jobReqs.preferred_skills.map(s => s.toLowerCase());
  const minExp = parseFloat(jobReqs.min_experience || 0);
  const maxSalary = jobReqs.max_salary;
  const maxNotice = jobReqs.max_notice_period;
  const reqWorkMode = jobReqs.work_mode;
  const reqLocation = (jobReqs.location || "").toLowerCase();
  
  const wRole = jobReqs.weights.role_fit;
  const wSkills = jobReqs.weights.skills_fit;
  const wExp = jobReqs.weights.experience_fit;
  const wBehav = jobReqs.weights.behavioral_fit;
  
  const synonyms = getSynonyms(targetTitle);
  const scoredCandidates = [];

  const candidatesToScore = [];
  const listToSearch = window.OFFLINE_CANDIDATES || [];
  
  for (let cand of listToSearch) {
    const profile = cand.profile;
    const currentTitle = (profile.current_title || "").toLowerCase();
    const headline = (profile.headline || "").toLowerCase();
    
    const candSkills = cand.skills.map(s => s.name.toLowerCase());
    const candSkillsSet = new Set(candSkills);
    
    let titleScore = 0;
    if (currentTitle.includes(targetTitle) || synonyms.some(syn => currentTitle.includes(syn))) {
      titleScore += 10;
    } else if (targetTitle.split(" ").some(word => word.length > 3 && currentTitle.includes(word))) {
      titleScore += 5;
    }
    
    if (headline.includes(targetTitle) || synonyms.some(syn => headline.includes(syn))) {
      titleScore += 5;
    }
    
    const reqMatchCount = reqSkills.filter(s => candSkillsSet.has(s)).length;
    const prefMatchCount = prefSkills.filter(s => candSkillsSet.has(s)).length;
    
    const filterScore = titleScore * 3.0 + reqMatchCount * 2.0 + prefMatchCount * 0.5;
    candidatesToScore.push({ cand, filterScore });
  }
  
  candidatesToScore.sort((a, b) => b.filterScore - a.filterScore);
  const topCandidates = candidatesToScore.slice(0, 300);

  for (let item of topCandidates) {
    const cand = item.cand;
    const profile = cand.profile;
    const currentTitle = (profile.current_title || "").toLowerCase();
    const headline = (profile.headline || "").toLowerCase();
    const summary = (profile.summary || "").toLowerCase();
    const signals = cand.redrob_signals || {};
    
    // 1. Role Fit (max 100)
    let roleFitScore = 0;
    if (currentTitle === targetTitle) roleFitScore += 60;
    else if (synonyms.some(syn => currentTitle === syn)) roleFitScore += 50;
    else if (currentTitle.includes(targetTitle)) roleFitScore += 40;
    else if (synonyms.some(syn => currentTitle.includes(syn))) roleFitScore += 35;
    else if (targetTitle.split(" ").some(word => word.length > 3 && currentTitle.includes(word))) roleFitScore += 20;
    
    if (headline.includes(targetTitle)) roleFitScore += 15;
    else if (synonyms.some(syn => headline.includes(syn))) roleFitScore += 10;
    
    const careerHistory = cand.career_history || [];
    let pastMatches = 0;
    for (let job of careerHistory) {
      const pastTitle = (job.title || "").toLowerCase();
      if (pastTitle === targetTitle || synonyms.includes(pastTitle)) {
        pastMatches++;
      }
    }
    if (pastMatches > 0) roleFitScore += Math.min(20, pastMatches * 10);
    
    const summaryMatches = targetTitle.split(" ").filter(w => w.length > 3 && summary.includes(w)).length;
    if (summaryMatches > 0) roleFitScore += Math.min(5, summaryMatches * 2);
    roleFitScore = Math.min(100, roleFitScore);

    // 2. Skills Fit (max 100)
    let skillsFitScore = 0;
    const matchedSkills = [];
    const matchedPrefSkills = [];
    const skillsDetails = [];
    
    const candSkillsMap = {};
    for (let s of cand.skills) {
      candSkillsMap[s.name.toLowerCase()] = s;
    }
    
    let skillWeightsSum = 0;
    let skillScoresSum = 0;
    
    for (let s of reqSkills) {
      skillWeightsSum += 10;
      if (candSkillsMap[s]) {
        matchedSkills.push(s);
        const sInfo = candSkillsMap[s];
        
        let profMult = 0.4;
        if (sInfo.proficiency === "expert") profMult = 1.0;
        else if (sInfo.proficiency === "advanced") profMult = 0.8;
        else if (sInfo.proficiency === "intermediate") profMult = 0.6;
        
        const assessmentScore = (signals.skill_assessment_scores || {})[s];
        if (assessmentScore !== undefined) {
          profMult = Math.max(profMult, parseFloat(assessmentScore) / 100.0);
        }
        
        const endoFactor = 1.0 + Math.min(0.2, Math.log1p(sInfo.endorsements || 0) / 20.0);
        const skillScore = Math.min(100, profMult * 100 * endoFactor);
        skillScoresSum += skillScore * 10;
        skillsDetails.push({ name: s, score: Math.round(skillScore), is_required: true });
      }
    }
    
    for (let s of prefSkills) {
      skillWeightsSum += 5;
      if (candSkillsMap[s]) {
        matchedPrefSkills.push(s);
        const sInfo = candSkillsMap[s];
        
        let profMult = 0.4;
        if (sInfo.proficiency === "expert") profMult = 1.0;
        else if (sInfo.proficiency === "advanced") profMult = 0.8;
        else if (sInfo.proficiency === "intermediate") profMult = 0.6;
        
        const assessmentScore = (signals.skill_assessment_scores || {})[s];
        if (assessmentScore !== undefined) {
          profMult = Math.max(profMult, parseFloat(assessmentScore) / 100.0);
        }
        
        const endoFactor = 1.0 + Math.min(0.2, Math.log1p(sInfo.endorsements || 0) / 20.0);
        const skillScore = Math.min(100, profMult * 100 * endoFactor);
        skillScoresSum += skillScore * 5;
        skillsDetails.push({ name: s, score: Math.round(skillScore), is_required: false });
      }
    }
    
    if (skillWeightsSum > 0) {
      skillsFitScore = Math.round(skillScoresSum / skillWeightsSum);
    } else {
      skillsFitScore = 100;
    }

    // 3. Experience Fit (max 100)
    let expFitScore = 100;
    const candExp = parseFloat(profile.years_of_experience || 0);
    if (candExp < minExp) {
      const deficit = minExp - candExp;
      expFitScore = Math.max(0, 100 - (deficit * 25));
    } else if (candExp > minExp + 10) {
      const surplus = candExp - (minExp + 10);
      expFitScore = Math.max(70, 100 - (surplus * 2));
    }

    // 4. Behavioral & Signals Fit (max 100)
    let behavFitScore = 0;
    if (signals.open_to_work_flag) behavFitScore += 20;
    
    const responseRate = parseFloat(signals.recruiter_response_rate || 0);
    behavFitScore += (responseRate * 20);
    
    const avgResp = parseFloat(signals.avg_response_time_hours || 200);
    if (avgResp < 12) behavFitScore += 20;
    else if (avgResp < 24) behavFitScore += 15;
    else if (avgResp < 72) behavFitScore += 10;
    else if (avgResp < 168) behavFitScore += 5;
    
    const completionRate = parseFloat(signals.interview_completion_rate || 0);
    behavFitScore += (completionRate * 20);
    
    const lastActive = signals.last_active_date || "";
    if (lastActive) {
      try {
        const activeDt = new Date(lastActive);
        const currDt = new Date("2026-07-02");
        const diffTime = Math.abs(currDt - activeDt);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays <= 30) behavFitScore += 10;
        else if (diffDays <= 90) behavFitScore += 5;
      } catch(e) {
        behavFitScore += 5;
      }
    } else {
      behavFitScore += 5;
    }
    
    const completeness = parseFloat(signals.profile_completeness_score || 0);
    behavFitScore += (completeness / 100.0 * 10);
    behavFitScore = Math.min(100, behavFitScore);

    // Alerts & Constraints
    const alerts = [];
    let salaryPenalty = 0;
    let noticePenalty = 0;
    let locationPenalty = 0;
    
    const expSalaryMin = parseFloat((signals.expected_salary_range_inr_lpa || {}).min || 0);
    const expSalaryMax = parseFloat((signals.expected_salary_range_inr_lpa || {}).max || 0);
    
    if (maxSalary && expSalaryMin > maxSalary) {
      alerts.push({
        type: "salary",
        severity: "high",
        message: `Expected salary (${expSalaryMin}-${expSalaryMax} LPA) exceeds budget (${maxSalary} LPA)`
      });
      salaryPenalty = Math.min(20, (expSalaryMin - maxSalary) * 2);
    }
    
    const noticePeriod = parseInt(signals.notice_period_days || 0);
    if (maxNotice && noticePeriod > maxNotice) {
      alerts.push({
        type: "notice",
        severity: "medium",
        message: `Notice period (${noticePeriod} days) exceeds maximum (${maxNotice} days)`
      });
      noticePenalty = Math.min(15, (noticePeriod - maxNotice) * 0.2);
    }
    
    const candLocation = (profile.location || "").toLowerCase();
    const candCountry = (profile.country || "").toLowerCase();
    const willingRelocate = signals.willing_to_relocate;
    const preferredMode = signals.preferred_work_mode || "remote";
    
    if (reqWorkMode === "onsite" || reqWorkMode === "hybrid") {
      if (reqLocation && !candLocation.includes(reqLocation) && !candCountry.includes(reqLocation)) {
        if (!willingRelocate) {
          alerts.push({
            type: "location",
            severity: "high",
            message: `Located in ${profile.location} (${profile.country.toUpperCase()}) and not willing to relocate for ${reqWorkMode} role`
          });
          locationPenalty = 25;
        } else {
          alerts.push({
            type: "location",
            severity: "low",
            message: `Located in ${profile.location}, but willing to relocate`
          });
          locationPenalty = 5;
        }
      }
    }

    const rawScore = (roleFitScore * wRole) + (skillsFitScore * wSkills) + (expFitScore * wExp) + (behavFitScore * wBehav);
    const finalScore = Math.max(0, Math.min(100, rawScore - salaryPenalty - noticePenalty - locationPenalty));

    // Dynamic justifications
    let justification = `Professional with ${candExp.toFixed(1)} years of experience, currently working as ${profile.current_title}. `;
    if (currentTitle.includes(targetTitle) || synonyms.some(syn => currentTitle.includes(syn))) {
      justification = `Currently working as a ${profile.current_title} with ${candExp.toFixed(1)} years of total experience. `;
    }
    if (reqSkills.length > 0) {
      const pct = (matchedSkills.length / reqSkills.length) * 100;
      if (pct === 100) justification += `Matches 100% of the core required skills (${matchedSkills.length}/${reqSkills.length}).`;
      else if (pct >= 50) justification += `Demonstrates strong alignment with core skills, matching ${matchedSkills.length} out of ${reqSkills.length} required technologies.`;
      else if (matchedSkills.length > 0) justification += `Matches ${matchedSkills.length} core skills, with some gaps in remaining required technologies.`;
      else justification += `Does not match the core requested skills but has relevant background.`;
    }
    if (expFitScore < 75) {
      justification += " Note that their years of experience is slightly below the target requirement.";
    }

    const concerns = alerts.map(a => a.message);
    if (noticePeriod > 90) concerns.push(`Notice period is very long (${noticePeriod} days).`);
    if (parseFloat(signals.interview_completion_rate || 0) < 0.60) {
      concerns.push(`Low interview attendance rate (${Math.round(parseFloat(signals.interview_completion_rate || 0)*100)}%).`);
    }

    const questions = [
      `Given your current role as a ${profile.current_title}, how do you see yourself transitioning to our ${jobReqs.title} role?`
    ];
    if (matchedSkills.length > 0) {
      questions.push(`Can you explain a complex project where you leveraged your expertise in ${matchedSkills[0].toUpperCase()}?`);
    }
    const unmatched = reqSkills.filter(s => !matchedSkills.includes(s));
    if (unmatched.length > 0) {
      questions.push(`Our stack relies heavily on ${unmatched[0].toUpperCase()}, which isn't explicitly listed in your profile. Do you have any exposure to it, or similar technologies?`);
    }
    if (noticePeriod > 60) {
      questions.push(`We are looking to fill this role relatively quickly. What is the flexibility on your ${noticePeriod} days notice period?`);
    }

    scoredCandidates.push({
      candidate_id: cand.candidate_id,
      name: profile.anonymized_name,
      headline: profile.headline || `${profile.current_title} at ${profile.current_company}`,
      current_title: profile.current_title,
      years_of_experience: candExp,
      location: `${profile.location}, ${profile.country.toUpperCase()}`,
      final_score: Math.round(finalScore * 10) / 10,
      breakdown: {
        role_fit: Math.round(roleFitScore * 10) / 10,
        skills_fit: Math.round(skillsFitScore * 10) / 10,
        experience_fit: Math.round(expFitScore * 10) / 10,
        behavioral_fit: Math.round(behavFitScore * 10) / 10
      },
      matched_skills: matchedSkills,
      matched_pref_skills: matchedPrefSkills,
      skills_details: skillsDetails,
      alerts: alerts,
      justification: justification,
      concerns: concerns,
      questions: questions,
      signals: {
        open_to_work: signals.open_to_work_flag,
        expected_salary: `${expSalaryMin}-${expSalaryMax} LPA`,
        notice_period: noticePeriod,
        work_mode: preferredMode.charAt(0).toUpperCase() + preferredMode.slice(1),
        responsiveness: avgResp < 24 && responseRate > 0.8 ? "High" : avgResp < 72 ? "Medium" : "Low"
      }
    });
  }

  scoredCandidates.sort((a, b) => b.final_score - a.final_score);
  return scoredCandidates.slice(0, 50);
}
