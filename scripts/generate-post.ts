import "dotenv/config";
import { Client } from "@langchain/langgraph-sdk";
import {
  SKIP_CONTENT_RELEVANCY_CHECK,
  SKIP_USED_URLS_CHECK,
  TEXT_ONLY_MODE,
} from "../src/agents/generate-post/constants.js";

/**
 * Generate a post based on a LangChain blog post.
 * This may be modified to generate posts for other content.
 */
async function invokeGraph() {
 
  const link = "https://docs.langchain.com/oss/python/langgraph/overview";

  
  const client = new Client({
    apiUrl: process.env.LANGGRAPH_API_URL || "http://localhost:54367",
  });

  const { thread_id } = await client.threads.create();
  const run = await client.runs.create(thread_id, "generate_post", {
    input: {
      links: [link],
    },
    config: {
      configurable: {
        // By default, the graph will read these values from the environment
        // [TWITTER_USER_ID]: process.env.TWITTER_USER_ID,
        // [LINKEDIN_USER_ID]: process.env.LINKEDIN_USER_ID,
        // Quickstart-friendly default: run in text-only mode so we don't require
        // image extraction/validation/upload (Supabase/Twitter media), or YouTube handling.
        // If you followed the full setup instructions, you may set this to false.
        [TEXT_ONLY_MODE]: false,
        // These will skip content relevancy checks and used URLs checks
        [SKIP_CONTENT_RELEVANCY_CHECK]: true,
        [SKIP_USED_URLS_CHECK]: true,
      },
    },
  });

  // Print identifiers so we can inspect the run + state.
  console.log(
    JSON.stringify(
      {
        thread_id,
        run_id: (run as any)?.run_id,
        graph_id: "generate_post",
        apiUrl: process.env.LANGGRAPH_API_URL || "http://localhost:54367",
        link,
      },
      null,
      2,
    ),
  );
}

invokeGraph().catch(console.error);
