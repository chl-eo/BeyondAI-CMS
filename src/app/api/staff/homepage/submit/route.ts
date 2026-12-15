import { getAuth } from "@/server/auth";
import { readAuthEnvironment } from "@/server/auth/environment";
import { getDatabase } from "@/server/db";
import { handleHomepageSubmission } from "@/server/homepage/review-handler";
import { createSubmissionStore } from "@/server/homepage/submit";

export function POST(request: Request) {
  return handleHomepageSubmission(getAuth(), request, readAuthEnvironment(process.env).baseURL, createSubmissionStore(getDatabase()));
}
