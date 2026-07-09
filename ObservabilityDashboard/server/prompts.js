// Dataset used by the "Random" traffic mode — deliberately varied in topic and
// length so throughput/latency panels show realistic spread instead of one
// uniform request shape.
export const PROMPT_DATASET = [
  "What is the difference between TCP and UDP?",
  "Write a haiku about autumn leaves.",
  "Explain what a hash table is to a beginner programmer.",
  "List three benefits of unit testing.",
  "What causes the seasons on Earth?",
  "Summarize the plot of Romeo and Juliet in two sentences.",
  "How does a binary search algorithm work?",
  "Give me a recipe idea using chickpeas and spinach.",
  "What is the capital of Australia?",
  "Explain the CAP theorem in distributed systems.",
  "Write a short product description for a reusable water bottle.",
  "What are the main differences between REST and GraphQL?",
  "Describe how photosynthesis works.",
  "What is the time complexity of quicksort in the average case?",
  "Write a two-sentence bedtime story about a curious fox.",
  "Explain what an observability stack is and why teams use one.",
  "What is the difference between a process and a thread?",
  "Give three tips for writing clear commit messages.",
  "What is the significance of the Turing test?",
  "Explain eventual consistency in distributed databases.",
  "Write a limerick about a programmer debugging code at midnight.",
  "What are the health benefits of regular walking?",
  "Explain the difference between supervised and unsupervised learning.",
  "What is a load balancer and why is it used?",
  "Describe the water cycle in simple terms.",
  "What is the difference between latency and throughput?",
  "Write a short toast for a friend's graduation.",
  "Explain what garbage collection does in a programming language.",
  "What are the main causes of inflation in an economy?",
  "Describe how a car's braking system works.",
  "What is the difference between authentication and authorization?",
  "Write a short motivational quote about persistence.",
  "Explain what a content delivery network (CDN) does.",
  "What is the difference between horizontal and vertical scaling?",
  "Describe the basic rules of chess to someone who has never played.",
  "What is quantum entanglement, explained simply?",
  "Write a short paragraph describing a quiet morning by the sea.",
  "Explain what a race condition is in concurrent programming.",
  "What are the pros and cons of remote work?",
  "Describe how vaccines help the immune system.",
  "What is the difference between a compiler and an interpreter?",
  "Write a brief history of the internet in three sentences.",
  "Explain what caching is and why it improves performance."
];

// A long, fixed context block for the "Shared prefix" traffic mode. Needs to be
// long enough to span multiple KV-cache blocks (vLLM's default block size is 128
// tokens) so repeated requests actually register prefix-cache hits rather than
// falling just short of one full block — verified empirically against a real
// vLLM instance while building this feature.
export const SHARED_PREFIX =
  "You are a helpful assistant with expertise in distributed systems, cloud " +
  "infrastructure, and machine learning operations. You provide clear, concise, " +
  "and technically accurate answers. Always consider production readiness, " +
  "observability, and cost efficiency in your responses. Here is background " +
  "context about the system you are helping with: it is a proof of concept that " +
  "deploys a small language model behind an OpenAI-compatible API, fronted by a " +
  "React-based UI that can generate synthetic load and visualize metrics in " +
  "Grafana dashboards backed by Prometheus. The stack has three independently " +
  "deployable services. The first runs vLLM on a CPU-only machine and exposes " +
  "chat completion, health, and metrics endpoints. The second runs Prometheus, " +
  "Grafana, and Tempo together, with dashboards pulled directly from the " +
  "official vLLM GitHub repository so they render immediately with no manual " +
  "import step. The third is a small React application paired with an Express " +
  "backend that fires configurable synthetic load at the model deployment " +
  "service, while embedding the Grafana dashboard directly in the page so a " +
  "tester can watch metrics update in real time as load is generated. Given all " +
  "of this context, answer the following question concisely.";

// Short suffixes appended to SHARED_PREFIX — each request keeps the identical
// prefix (for cache reuse) but varies the tail so responses aren't all identical.
export const SHARED_PREFIX_SUFFIXES = [
  "What is the capital of France?",
  "What is the capital of Germany?",
  "What is the capital of Italy?",
  "What is the capital of Japan?",
  "What is the capital of Brazil?",
  "Name one benefit of continuous batching.",
  "Name one benefit of prefix caching.",
  "What does PagedAttention help with?",
  "Why might a request get truncated?",
  "What is a KV cache, in one sentence?"
];

// Neutral filler used to pad prompts toward a target token count for the
// "target context length" knob. Repeated/truncated as needed.
export const FILLER_TEXT =
  "In distributed systems design, teams commonly trade off consistency, " +
  "availability, and partition tolerance depending on the needs of the " +
  "application. Observability practices such as structured logging, metrics " +
  "collection, and distributed tracing help operators understand system " +
  "behavior under real traffic rather than relying on assumptions made during " +
  "development. Capacity planning, load testing, and gradual rollouts further " +
  "reduce the risk of incidents when deploying changes to production " +
  "environments serving real user traffic. ";

export function randomPrompt() {
  return PROMPT_DATASET[Math.floor(Math.random() * PROMPT_DATASET.length)];
}

export function randomSharedPrefixPrompt() {
  const suffix =
    SHARED_PREFIX_SUFFIXES[Math.floor(Math.random() * SHARED_PREFIX_SUFFIXES.length)];
  return `${SHARED_PREFIX} ${suffix}`;
}

// Rough English heuristic (~0.75 words per token) — good enough for a UI slider,
// not meant to match the model's real tokenizer exactly.
const WORDS_PER_TOKEN = 0.75;

export function padToApproxTokens(text, targetTokens) {
  if (!targetTokens || targetTokens <= 0) return text;
  const targetWords = Math.ceil(targetTokens * WORDS_PER_TOKEN);
  const currentWords = text.split(/\s+/).filter(Boolean).length;
  if (currentWords >= targetWords) return text;

  const fillerWords = FILLER_TEXT.split(/\s+/).filter(Boolean);
  const needed = targetWords - currentWords;
  const padding = [];
  while (padding.length < needed) {
    padding.push(...fillerWords);
  }
  return `${text} ${padding.slice(0, needed).join(" ")}`;
}
