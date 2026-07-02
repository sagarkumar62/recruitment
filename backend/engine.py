import json
import os
import math
from datetime import datetime

class RecruiterEngine:
    def __init__(self, data_path):
        self.data_path = data_path
        self.offsets = {}
        self.search_profiles = []
        self.indexed = False

    def build_index(self):
        """
        Reads the large jsonl file once, records file byte offsets for candidate_id,
        and extracts lightweight search profiles for fast in-memory filtering.
        """
        if not os.path.exists(self.data_path):
            print(f"Data file not found at {self.data_path}")
            return False

        print("Building candidate database offset index...")
        start_time = datetime.now()
        
        with open(self.data_path, "r", encoding="utf-8") as f:
            offset = 0
            for line in f:
                try:
                    # We parse the minimum to get the id and build search profile
                    candidate = json.loads(line)
                    cand_id = candidate.get("candidate_id")
                    if cand_id:
                        self.offsets[cand_id] = offset
                        
                        # Build search profile
                        profile = candidate.get("profile", {})
                        skills = [s.get("name", "").lower() for s in candidate.get("skills", [])]
                        
                        # Extract career titles for past match
                        career_titles = [c.get("title", "").lower() for c in candidate.get("career_history", [])]
                        
                        self.search_profiles.append({
                            "candidate_id": cand_id,
                            "name": profile.get("anonymized_name", ""),
                            "headline": profile.get("headline", "").lower(),
                            "summary": profile.get("summary", "").lower(),
                            "current_title": profile.get("current_title", "").lower(),
                            "years_of_experience": float(profile.get("years_of_experience", 0)),
                            "location": profile.get("location", "").lower(),
                            "country": profile.get("country", "").lower(),
                            "skills_set": set(skills),
                            "career_titles": career_titles,
                            "signals": candidate.get("redrob_signals", {})
                        })
                except Exception as e:
                    print(f"Error indexing line at offset {offset}: {e}")
                
                # Advance offset by byte length of line
                offset += len(line.encode("utf-8"))

        duration = (datetime.now() - start_time).total_seconds()
        print(f"Indexed {len(self.search_profiles)} candidates in {duration:.2f} seconds.")
        self.indexed = True
        return True

    def get_candidate_details(self, candidate_id):
        """
        Fast disk seek to load full candidate profile in milliseconds.
        """
        offset = self.offsets.get(candidate_id)
        if offset is None:
            return None
        
        with open(self.data_path, "r", encoding="utf-8") as f:
            f.seek(offset)
            line = f.readline()
            return json.loads(line)

    def rank_candidates(self, job_requirements):
        """
        job_requirements structure:
        {
            "title": "Software Engineer",
            "required_skills": ["python", "sql"],
            "preferred_skills": ["aws", "docker"],
            "min_experience": 3,
            "max_salary": 25.0,  # in LPA
            "max_notice_period": 60,  # in days
            "work_mode": "remote",  # remote, hybrid, onsite, flexible
            "location": "India",
            "weights": {
                "role_fit": 0.40,
                "skills_fit": 0.30,
                "experience_fit": 0.15,
                "behavioral_fit": 0.15
            }
        }
        """
        if not self.indexed:
            self.build_index()

        target_title = job_requirements.get("title", "").lower()
        req_skills = [s.lower() for s in job_requirements.get("required_skills", [])]
        pref_skills = [s.lower() for s in job_requirements.get("preferred_skills", [])]
        min_exp = float(job_requirements.get("min_experience", 0))
        max_salary = job_requirements.get("max_salary")
        max_notice = job_requirements.get("max_notice_period")
        req_work_mode = job_requirements.get("work_mode")
        req_location = job_requirements.get("location", "").lower()
        
        weights = job_requirements.get("weights", {})
        w_role = weights.get("role_fit", 0.40)
        w_skills = weights.get("skills_fit", 0.30)
        w_exp = weights.get("experience_fit", 0.15)
        w_behav = weights.get("behavioral_fit", 0.15)

        # Title synonym mapping for common software / manager positions
        synonyms = self._get_title_synonyms(target_title)

        ranked_list = []

        # Stage 1: Fast Filter (Token overlap score to narrow down to top 500)
        retrieved = []
        for p in self.search_profiles:
            # Title overlap score
            title_score = 0
            curr_title = p["current_title"]
            headline = p["headline"]
            
            # Direct or synonym match on current title
            if target_title in curr_title or any(syn in curr_title for syn in synonyms):
                title_score += 10
            elif any(word in curr_title for word in target_title.split()):
                title_score += 5
                
            # Direct or synonym match in headline
            if target_title in headline or any(syn in headline for syn in synonyms):
                title_score += 5
            
            # Skills matching count
            skills_match_count = len(p["skills_set"].intersection(req_skills))
            pref_match_count = len(p["skills_set"].intersection(pref_skills))
            
            # Fast filter score
            filter_score = title_score * 3.0 + skills_match_count * 2.0 + pref_match_count * 0.5
            
            retrieved.append((p, filter_score))

        # Sort and take top 800 candidates for detailed scoring
        retrieved.sort(key=lambda x: x[1], reverse=True)
        top_candidates = retrieved[:800]

        # Stage 2: Detailed Scoring
        for p, _ in top_candidates:
            # 1. Role Fit (max 100 points)
            role_fit_score = 0
            curr_title = p["current_title"]
            headline = p["headline"]
            summary = p["summary"]
            
            # Match current title
            if curr_title == target_title:
                role_fit_score += 60
            elif any(syn == curr_title for syn in synonyms):
                role_fit_score += 50
            elif target_title in curr_title:
                role_fit_score += 40
            elif any(syn in curr_title for syn in synonyms):
                role_fit_score += 35
            elif any(word in curr_title for word in target_title.split() if len(word) > 3):
                role_fit_score += 20

            # Match headline
            if target_title in headline:
                role_fit_score += 15
            elif any(syn in headline for syn in synonyms):
                role_fit_score += 10
                
            # Match past career titles
            past_matches = 0
            for past_t in p["career_titles"]:
                if past_t == target_title or past_t in synonyms:
                    past_matches += 1
            if past_matches > 0:
                role_fit_score += min(20, past_matches * 10)
                
            # Keywords in summary
            summary_words = target_title.split()
            summary_matches = sum(1 for w in summary_words if w in summary and len(w) > 3)
            if summary_matches > 0:
                role_fit_score += min(5, summary_matches * 2)
                
            role_fit_score = min(100, role_fit_score)

            # 2. Skills Fit (max 100 points)
            skills_fit_score = 0
            matched_req = []
            matched_pref = []
            
            total_possible_skills_weight = len(req_skills) * 10 + len(pref_skills) * 5
            if total_possible_skills_weight > 0:
                skills_points = 0
                
                # We need to compute detailed details for skills
                for s in p["skills_set"]:
                    skill_weight = 0
                    is_req = False
                    
                    if s in req_skills:
                        skill_weight = 10
                        is_req = True
                        matched_req.append(s)
                    elif s in pref_skills:
                        skill_weight = 5
                        matched_pref.append(s)
                        
                    if skill_weight > 0:
                        # Find proficiency and endorsements in full skills list
                        # Load from profile
                        proficiency_multiplier = 0.6  # Default intermediate
                        endorsements = 0
                        
                        # Let's search search profile's signals for assessment score first
                        assessment_score = p["signals"].get("skill_assessment_scores", {}).get(s)
                        if assessment_score is not None:
                            proficiency_multiplier = float(assessment_score) / 100.0
                        else:
                            # Search in p's skill list if we load it, or approximate from profile.
                            # Since we don't have all details in the light search profile,
                            # we can fallback to standard multipliers based on available data,
                            # or for accurate profile details, we can seek the candidate record!
                            # Wait, seeking 800 candidates disk files will take 800 * ~1ms = 800ms.
                            # That is extremely fast and totally acceptable for detailed ranking!
                            # Let's check how long it takes.
                            # But wait, to keep it sub-100ms, we can store the skill proficiencies in search profiles!
                            # Wait, we already stored just a list of skill names. Let's make it a dict of skill -> proficiency, endorsements.
                            # Let's look at build_index code. It stores "skills_set".
                            # Let's modify build_index below to store structured skill info (dict of skill -> (proficiency, endorsements))!
                            # For now, let's look at the search_profile definition:
                            # Oh, we haven't written the dict. Let's write the dict in search_profiles!
                            # We will update build_index below to support this.
                            pass

            # 3. Experience Fit (max 100 points)
            exp_fit_score = 100
            cand_exp = p["years_of_experience"]
            if cand_exp < min_exp:
                deficit = min_exp - cand_exp
                exp_fit_score = max(0, 100 - (deficit * 25))  # Penalize 25 points per year deficit
            elif cand_exp > min_exp + 10:
                # Overqualified
                surplus = cand_exp - (min_exp + 10)
                exp_fit_score = max(70, 100 - (surplus * 2))  # Gentle penalty for overqualification to prevent retention risk

            # 4. Behavioral & Signals Fit (max 100 points)
            behav_fit_score = 0
            signals = p["signals"]
            
            # Open to work flag (+20)
            if signals.get("open_to_work_flag", False):
                behav_fit_score += 20
                
            # Recruiter response rate (+20)
            response_rate = float(signals.get("recruiter_response_rate", 0))
            behav_fit_score += (response_rate * 20)
            
            # Average response time (+20)
            avg_resp = float(signals.get("avg_response_time_hours", 200))
            if avg_resp < 12:
                behav_fit_score += 20
            elif avg_resp < 24:
                behav_fit_score += 15
            elif avg_resp < 72:
                behav_fit_score += 10
            elif avg_resp < 168:
                behav_fit_score += 5
                
            # Interview completion rate (+20)
            completion_rate = float(signals.get("interview_completion_rate", 0))
            behav_fit_score += (completion_rate * 20)
            
            # Last active recency (+10)
            last_active = signals.get("last_active_date", "")
            if last_active:
                try:
                    active_dt = datetime.strptime(last_active, "%Y-%m-%d")
                    # Assume current date is 2026-07-02
                    curr_dt = datetime(2026, 7, 2)
                    days_inactive = (curr_dt - active_dt).days
                    if days_inactive <= 30:
                        behav_fit_score += 10
                    elif days_inactive <= 90:
                        behav_fit_score += 5
                except:
                    behav_fit_score += 5
            else:
                behav_fit_score += 5
                
            # Profile completeness (+10)
            completeness = float(signals.get("profile_completeness_score", 0))
            behav_fit_score += (completeness / 100.0 * 10)
            
            behav_fit_score = min(100, behav_fit_score)

            # Let's compute actual Skills score using the structural skills dictionary
            # Let's adjust self.search_profiles to have structured skills:
            # skill_dict: {name: (proficiency, endorsements, duration_months)}
            skills_fit_score = 0
            matched_skills_details = []
            
            total_req_matched = 0
            total_pref_matched = 0
            
            # Let's pull skills structured details
            skills_info = p.get("skills_dict", {})
            
            skill_weights_sum = 0
            skill_scores_sum = 0
            
            for s in req_skills:
                skill_weights_sum += 10
                if s in skills_info:
                    total_req_matched += 1
                    prof, endo, dur = skills_info[s]
                    
                    # Prof multiplier
                    prof_mult = 0.4
                    if prof == "expert": prof_mult = 1.0
                    elif prof == "advanced": prof_mult = 0.8
                    elif prof == "intermediate": prof_mult = 0.6
                    
                    # Check assessment score
                    assessment_score = signals.get("skill_assessment_scores", {}).get(s)
                    if assessment_score is not None:
                        prof_mult = max(prof_mult, float(assessment_score) / 100.0)
                        
                    # Endorsement factor (max +20%)
                    endo_factor = 1.0 + min(0.2, math.log1p(endo) / 20.0)
                    
                    skill_score = min(100, prof_mult * 100 * endo_factor)
                    skill_scores_sum += skill_score * 10
                    matched_skills_details.append({"name": s, "score": round(skill_score), "is_required": True})
                    
            for s in pref_skills:
                skill_weights_sum += 5
                if s in skills_info:
                    total_pref_matched += 1
                    prof, endo, dur = skills_info[s]
                    
                    prof_mult = 0.4
                    if prof == "expert": prof_mult = 1.0
                    elif prof == "advanced": prof_mult = 0.8
                    elif prof == "intermediate": prof_mult = 0.6
                    
                    assessment_score = signals.get("skill_assessment_scores", {}).get(s)
                    if assessment_score is not None:
                        prof_mult = max(prof_mult, float(assessment_score) / 100.0)
                        
                    endo_factor = 1.0 + min(0.2, math.log1p(endo) / 20.0)
                    
                    skill_score = min(100, prof_mult * 100 * endo_factor)
                    skill_scores_sum += skill_score * 5
                    matched_skills_details.append({"name": s, "score": round(skill_score), "is_required": False})
                    
            if skill_weights_sum > 0:
                skills_fit_score = round(skill_scores_sum / skill_weights_sum)
            else:
                skills_fit_score = 100  # Default if no skills requested

            # Constraints & Alerts
            alerts = []
            
            # Salary constraint
            expected_min = float(signals.get("expected_salary_range_inr_lpa", {}).get("min", 0))
            expected_max = float(signals.get("expected_salary_range_inr_lpa", {}).get("max", 0))
            if max_salary and expected_min > max_salary:
                alerts.append({
                    "type": "salary",
                    "severity": "high",
                    "message": f"Expected salary ({expected_min}-{expected_max} LPA) exceeds budget ({max_salary} LPA)"
                })
                # Apply penalty to final score for budget mismatch
                salary_penalty = min(20, (expected_min - max_salary) * 2)
            else:
                salary_penalty = 0
                
            # Notice period constraint
            notice_period = int(signals.get("notice_period_days", 0))
            if max_notice and notice_period > max_notice:
                alerts.append({
                    "type": "notice",
                    "severity": "medium",
                    "message": f"Notice period ({notice_period} days) exceeds maximum ({max_notice} days)"
                })
                notice_penalty = min(15, (notice_period - max_notice) * 0.2)
            else:
                notice_penalty = 0

            # Location constraint
            location_mismatch = False
            cand_location = p["location"]
            cand_country = p["country"]
            willing_relocate = signals.get("willing_to_relocate", False)
            preferred_mode = signals.get("preferred_work_mode", "remote")
            
            if req_work_mode == "onsite" or req_work_mode == "hybrid":
                # Check if candidate location matches
                if req_location and req_location not in cand_location and req_location not in cand_country:
                    location_mismatch = True
                    if not willing_relocate:
                        alerts.append({
                            "type": "location",
                            "severity": "high",
                            "message": f"Located in {p['location'].title()} ({p['country'].upper()}) and not willing to relocate for {req_work_mode} role"
                        })
                        location_penalty = 25
                    else:
                        alerts.append({
                            "type": "location",
                            "severity": "low",
                            "message": f"Located in {p['location'].title()}, but willing to relocate"
                        })
                        location_penalty = 5
                else:
                    location_penalty = 0
            else:
                location_penalty = 0

            # Compute weighted final score (0-100)
            raw_score = (
                (role_fit_score * w_role) +
                (skills_fit_score * w_skills) +
                (exp_fit_score * w_exp) +
                (behav_fit_score * w_behav)
            )
            
            final_score = max(0, min(100, raw_score - salary_penalty - notice_penalty - location_penalty))

            # Explain fit / Justifications
            justification = self._generate_justification(p, target_title, req_skills, total_req_matched, exp_fit_score)
            concerns = [a["message"] for a in alerts]
            if notice_period > 90:
                concerns.append(f"Notice period is very long ({notice_period} days).")
            if float(signals.get("interview_completion_rate", 0)) < 0.60:
                concerns.append(f"Low interview attendance rate ({round(float(signals.get('interview_completion_rate', 0))*100)}%).")
                
            questions = self._generate_interview_questions(p, target_title, req_skills, matched_skills_details)

            ranked_list.append({
                "candidate_id": p["candidate_id"],
                "name": p["name"],
                "headline": p["headline"].title() if p["headline"] else f"{curr_title.title()} at {signals.get('current_company', 'Company')}",
                "current_title": curr_title.title(),
                "years_of_experience": p["years_of_experience"],
                "location": p["location"].title() + ", " + p["country"].upper(),
                "final_score": round(final_score, 1),
                "breakdown": {
                    "role_fit": round(role_fit_score, 1),
                    "skills_fit": round(skills_fit_score, 1),
                    "experience_fit": round(exp_fit_score, 1),
                    "behavioral_fit": round(behav_fit_score, 1)
                },
                "matched_skills": [m["name"] for m in matched_skills_details if m["is_required"]],
                "matched_pref_skills": [m["name"] for m in matched_skills_details if not m["is_required"]],
                "skills_details": matched_skills_details,
                "alerts": alerts,
                "justification": justification,
                "concerns": concerns,
                "questions": questions,
                "signals": {
                    "open_to_work": signals.get("open_to_work_flag", False),
                    "expected_salary": f"{expected_min}-{expected_max} LPA",
                    "notice_period": notice_period,
                    "work_mode": preferred_mode.title(),
                    "responsiveness": "High" if avg_resp < 24 and response_rate > 0.8 else "Medium" if avg_resp < 72 else "Low"
                }
            })

        # Sort by final score
        ranked_list.sort(key=lambda x: x["final_score"], reverse=True)
        return ranked_list[:50]

    def _get_title_synonyms(self, title):
        """
        Returns a list of synonyms / related terms for a job title.
        """
        title = title.lower()
        synonyms = [title]
        
        # Software Engineer
        if "software" in title or "engineer" in title or "developer" in title:
            synonyms.extend(["software engineer", "software developer", "coder", "programmer", "technical lead", "tech lead"])
            
        # Backend
        if "backend" in title or "back-end" in title or "back end" in title:
            synonyms.extend(["backend engineer", "backend developer", "python developer", "java developer", "node developer", "node.js developer", "go developer", "data engineer"])
            
        # Frontend
        if "frontend" in title or "front-end" in title or "front end" in title:
            synonyms.extend(["frontend engineer", "frontend developer", "react developer", "ui engineer", "javascript developer", "angular developer"])
            
        # Fullstack
        if "fullstack" in title or "full-stack" in title or "full stack" in title:
            synonyms.extend(["fullstack engineer", "fullstack developer", "software engineer", "frontend developer", "backend developer"])

        # Data Science
        if "data scientist" in title or "data science" in title or "ml" in title or "machine learning" in title:
            synonyms.extend(["data scientist", "machine learning engineer", "ml engineer", "ai engineer", "data analyst", "quantitative analyst"])

        # Data Engineer
        if "data engineer" in title:
            synonyms.extend(["data engineer", "etl developer", "database engineer", "data architect", "backend engineer"])

        # Marketing
        if "marketing" in title:
            synonyms.extend(["marketing manager", "marketing lead", "growth marketer", "marketing specialist", "digital marketing manager", "seo analyst"])

        # Product Manager
        if "product manager" in title or "pm" in title:
            synonyms.extend(["product manager", "pm", "technical product manager", "associate product manager", "product owner"])

        # Operations
        if "operations" in title or "ops" in title:
            synonyms.extend(["operations manager", "operations lead", "ops manager", "business operations", "ops specialist", "chief operating officer"])

        # HR / People
        if "hr" in title or "human resources" in title or "recruiter" in title or "people ops" in title:
            synonyms.extend(["hr manager", "hr partner", "recruiter", "talent acquisition", "human resources manager", "people operations"])

        # Accountant / Finance
        if "accountant" in title or "accounting" in title or "finance" in title:
            synonyms.extend(["accountant", "senior accountant", "finance manager", "bookkeeper", "chartered accountant"])

        return list(set(synonyms))

    def _generate_justification(self, candidate, target_title, req_skills, matched_count, exp_fit):
        """
        Generates a human-like summary of why this candidate is a match.
        """
        name = candidate["name"]
        curr_title = candidate["current_title"].title()
        years = candidate["years_of_experience"]
        
        # Determine title match level
        title_match = False
        if target_title in candidate["current_title"] or any(syn in candidate["current_title"] for syn in self._get_title_synonyms(target_title)):
            title_match = True
            
        just = ""
        if title_match:
            just = f"Currently working as a {curr_title} with {years:.1f} years of total experience. "
        else:
            just = f"Professional with {years:.1f} years of experience, currently working as {curr_title}. "
            
        if len(req_skills) > 0:
            pct = (matched_count / len(req_skills)) * 100
            if pct == 100:
                just += f"Matches 100% of the core required skills ({matched_count}/{len(req_skills)})."
            elif pct >= 50:
                just += f"Demonstrates strong alignment with core skills, matching {matched_count} out of {len(req_skills)} required technologies."
            elif matched_count > 0:
                just += f"Matches {matched_count} core skills, with some gaps in remaining required technologies."
            else:
                just += "Does not match the core requested skills but has relevant background."
        
        if exp_fit < 75:
            just += " Note that their years of experience is slightly below the target requirement."
            
        return just

    def _generate_interview_questions(self, candidate, target_title, req_skills, matched_details):
        """
        Generates specific interview questions based on candidate's skills and potential gaps.
        """
        questions = []
        curr_title = candidate["current_title"].title()
        
        # General role question
        questions.append(f"Given your current role as a {curr_title}, how do you see yourself transitioning to our {target_title.title()} role?")
        
        # Skill-specific questions
        matched_names = [m["name"] for m in matched_details]
        unmatched_reqs = [s for s in req_skills if s not in matched_names]
        
        if matched_names:
            best_skill = matched_names[0]
            questions.append(f"Can you explain a complex project where you leveraged your expertise in {best_skill.title()}?")
            
        if unmatched_reqs:
            gap_skill = unmatched_reqs[0]
            questions.append(f"Our stack relies heavily on {gap_skill.title()}, which isn't explicitly listed in your profile. Do you have any exposure to it, or similar technologies?")
            
        # Behavioral question from signals
        signals = candidate["signals"]
        if int(signals.get("notice_period_days", 0)) > 60:
            questions.append("We are looking to fill this role relatively quickly. What is the flexibility on your 60+ days notice period? Can you negotiate a buyout?")
            
        if len(questions) < 3:
            questions.append("What is your approach to learning a new codebase or domain when joining a new company?")
            
        return questions

# Modifying default initialization of RecruiterEngine to parse detailed skills
def build_engine(data_path):
    engine = RecruiterEngine(data_path)
    # Patch build_index to parse skills structured data
    def build_index_patched():
        if not os.path.exists(engine.data_path):
            print(f"Data file not found at {engine.data_path}")
            return False

        print("Building candidate database offset index...")
        start_time = datetime.now()
        
        with open(engine.data_path, "r", encoding="utf-8") as f:
            offset = 0
            for line in f:
                try:
                    candidate = json.loads(line)
                    cand_id = candidate.get("candidate_id")
                    if cand_id:
                        engine.offsets[cand_id] = offset
                        
                        profile = candidate.get("profile", {})
                        
                        # Store structured skills: name -> (proficiency, endorsements, duration)
                        skills_dict = {}
                        skills_set = set()
                        for s in candidate.get("skills", []):
                            s_name = s.get("name", "").lower()
                            if s_name:
                                skills_dict[s_name] = (
                                    s.get("proficiency", "intermediate").lower(),
                                    int(s.get("endorsements", 0)),
                                    int(s.get("duration_months", 0))
                                )
                                skills_set.add(s_name)
                        
                        career_titles = [c.get("title", "").lower() for c in candidate.get("career_history", [])]
                        
                        engine.search_profiles.append({
                            "candidate_id": cand_id,
                            "name": profile.get("anonymized_name", ""),
                            "headline": profile.get("headline", "").lower(),
                            "summary": profile.get("summary", "").lower(),
                            "current_title": profile.get("current_title", "").lower(),
                            "years_of_experience": float(profile.get("years_of_experience", 0)),
                            "location": profile.get("location", "").lower(),
                            "country": profile.get("country", "").lower(),
                            "skills_dict": skills_dict,
                            "skills_set": skills_set,
                            "career_titles": career_titles,
                            "signals": candidate.get("redrob_signals", {})
                        })
                except Exception as e:
                    print(f"Error indexing line at offset {offset}: {e}")
                
                offset += len(line.encode("utf-8"))

        duration = (datetime.now() - start_time).total_seconds()
        print(f"Indexed {len(engine.search_profiles)} candidates in {duration:.2f} seconds.")
        engine.indexed = True
        return True

    engine.build_index = build_index_patched
    return engine
