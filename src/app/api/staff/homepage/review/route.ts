import { getAuth } from "@/server/auth";
import { readAuthEnvironment } from "@/server/auth/environment";
import { getDatabase } from "@/server/db";
import { createReviewStore } from "@/server/homepage/review";
import { handleHomepageReview } from "@/server/homepage/review-handler";

export function POST(request: Request) {
  return handleHomepageReview(getAuth(), request, readAuthEnvironment(process.env).baseURL, createReviewStore(getDatabase()));
}
