import os
import json
from flask import Flask, jsonify, request, send_from_directory
from engine import build_engine

app = Flask(__name__, static_folder="../frontend", static_url_path="")

DATA_PATH = r"C:\Users\hp\Downloads\[PUB] India_runs_data_and_ai_challenge\[PUB] India_runs_data_and_ai_challenge\India_runs_data_and_ai_challenge\candidates.jsonl"
JOBS_FILE = os.path.join(os.path.dirname(__file__), "jobs.json")

# Fallback to local subset JSONL if main path is not present (useful for Render deployment)
if not os.path.exists(DATA_PATH):
    DATA_PATH = os.path.join(os.path.dirname(__file__), "candidates_subset.jsonl")

print(f"Initializing AI Recruiter Engine with data: {DATA_PATH}")
engine = build_engine(DATA_PATH)
engine.build_index()

# Default jobs list in case jobs.json doesn't exist
DEFAULT_JOBS = [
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
]

def load_jobs():
    if os.path.exists(JOBS_FILE):
        try:
            with open(JOBS_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            print("Error loading jobs, fallback to defaults:", e)
    
    # Save default jobs
    save_jobs(DEFAULT_JOBS)
    return DEFAULT_JOBS

def save_jobs(jobs):
    try:
        with open(JOBS_FILE, "w", encoding="utf-8") as f:
            json.dump(jobs, f, indent=2)
    except Exception as e:
        print("Error saving jobs:", e)

@app.route("/")
def index():
    return app.send_static_file("index.html")

@app.route("/api/jobs", methods=["GET"])
def get_jobs():
    return jsonify(load_jobs())

@app.route("/api/jobs", methods=["POST"])
def add_job():
    data = request.json
    if not data or "title" not in data:
        return jsonify({"error": "Job title is required"}), 400
    
    jobs = load_jobs()
    
    # Create new job dict
    new_job = {
        "id": f"job_{len(jobs) + 1:03d}",
        "title": data.get("title"),
        "required_skills": [s.strip().lower() for s in data.get("required_skills", []) if s.strip()],
        "preferred_skills": [s.strip().lower() for s in data.get("preferred_skills", []) if s.strip()],
        "min_experience": float(data.get("min_experience", 0)),
        "max_salary": float(data.get("max_salary")) if data.get("max_salary") else None,
        "max_notice_period": int(data.get("max_notice_period")) if data.get("max_notice_period") else None,
        "work_mode": data.get("work_mode", "flexible"),
        "location": data.get("location", ""),
        "description": data.get("description", "")
    }
    
    jobs.append(new_job)
    save_jobs(jobs)
    return jsonify(new_job), 201

@app.route("/api/rank", methods=["POST"])
def rank_candidates():
    requirements = request.json
    if not requirements or "title" not in requirements:
        return jsonify({"error": "Job requirements with 'title' is required"}), 400
    
    try:
        ranked = engine.rank_candidates(requirements)
        return jsonify(ranked)
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route("/api/candidate/<candidate_id>", methods=["GET"])
def get_candidate(candidate_id):
    try:
        details = engine.get_candidate_details(candidate_id)
        if not details:
            return jsonify({"error": "Candidate not found"}), 404
        return jsonify(details)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    # Run server on port 5000
    app.run(host="127.0.0.1", port=5000, debug=True)
