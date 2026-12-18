import { useState, useEffect, useRef } from "react";
import {
  FiShield,
  FiAlertTriangle,
  FiSearch,
  FiAlertOctagon,
  FiGlobe,
  FiRefreshCw,
  FiExternalLink,
  FiUser,
  FiCalendar,
  FiAlertCircle,
  FiInbox,
} from "react-icons/fi";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import PageHeader from "../../components/common/PageHeader";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import Loader from "../../components/common/Loader";
import { formatDate } from "../../utils/formatters";

// Public Hacker News Algolia REST API endpoint for latest cybersecurity stories
const CYBERSECURITY_NEWS_API_URL =
  "https://hn.algolia.com/api/v1/search_by_date?query=cybersecurity&tags=story";
const NEWS_DISPLAY_COUNT = 8;

// Build a stable unique key for each article to prevent duplicates
function getArticleKey(article) {
  if (article?.objectID) return String(article.objectID);
  const rawTitle = (article?.title || article?.story_title || "").trim().toLowerCase();
  const rawUrl = (article?.url || article?.story_url || "").trim().toLowerCase();
  return `${rawTitle}|${rawUrl}`;
}

// Sort stories newest-first and remove duplicates by ID, URL, or title
function deduplicateAndSortNews(hits) {
  if (!Array.isArray(hits)) return [];

  const sorted = [...hits].sort((a, b) => {
    const timeA = a?.created_at_i ?? (a?.created_at ? Date.parse(a.created_at) / 1000 : 0);
    const timeB = b?.created_at_i ?? (b?.created_at ? Date.parse(b.created_at) / 1000 : 0);
    return timeB - timeA;
  });

  const seenIds = new Set();
  const seenUrls = new Set();
  const seenTitles = new Set();

  return sorted.filter((item) => {
    if (!item) return false;

    const id = item.objectID ? String(item.objectID) : "";
    const url = (item.url || item.story_url || "").trim().toLowerCase().replace(/\/+$/, "");
    const title = (item.title || item.story_title || "").trim().toLowerCase();

    if (!title && !url) return false;
    if (id && seenIds.has(id)) return false;
    if (url && seenUrls.has(url)) return false;
    if (title && seenTitles.has(title)) return false;

    if (id) seenIds.add(id);
    if (url) seenUrls.add(url);
    if (title) seenTitles.add(title);
    return true;
  });
}

// Pick the latest unique articles while avoiding repeating already-shown ones on Refresh
function selectNextNewsBatch(uniqueArticles, shownIds) {
  if (uniqueArticles.length === 0) return [];

  const unseen = uniqueArticles.filter((item) => !shownIds.has(getArticleKey(item)));

  if (unseen.length >= NEWS_DISPLAY_COUNT) {
    const batch = unseen.slice(0, NEWS_DISPLAY_COUNT);
    batch.forEach((item) => shownIds.add(getArticleKey(item)));
    return batch;
  }

  // Fewer than NEWS_DISPLAY_COUNT unseen articles remain: show unseen ones first,
  // reset tracking, and fill any remaining slots from the newest articles without duplicates
  const batch = [...unseen];
  const batchKeys = new Set(batch.map(getArticleKey));
  shownIds.clear();

  for (const item of uniqueArticles) {
    if (batch.length >= NEWS_DISPLAY_COUNT) break;
    const key = getArticleKey(item);
    if (!batchKeys.has(key)) {
      batch.push(item);
      batchKeys.add(key);
    }
  }

  batch.forEach((item) => shownIds.add(getArticleKey(item)));
  return batch;
}

const initialWeeklyData = [
  { day: "Mon", threats: 2 },
  { day: "Tue", threats: 1 },
  { day: "Wed", threats: 3 },
  { day: "Thu", threats: 0 },
  { day: "Fri", threats: 2 },
  { day: "Sat", threats: 1 },
  { day: "Sun", threats: 0 },
];

export default function SecurityCommandCenter() {
  const [command, setCommand] = useState("");
  const [result, setResult] = useState(null);

  const [score, setScore] = useState(() => {
    try {
      const saved = localStorage.getItem("securityScore");
      return saved !== null && !isNaN(Number(saved)) ? Number(saved) : 82;
    } catch {
      return 82;
    }
  });

  const [history, setHistory] = useState(() => {
    try {
      const saved = localStorage.getItem("commandHistory");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Cybersecurity News REST API states
  const [news, setNews] = useState([]);
  const [isLoadingNews, setIsLoadingNews] = useState(true);
  const [newsError, setNewsError] = useState(null);
  // Incrementing this counter triggers useEffect to re-fetch news on Refresh/Retry
  const [newsRetryCount, setNewsRetryCount] = useState(0);
  // Track displayed article keys across refreshes so Refresh avoids repeating the same articles
  const shownArticleIdsRef = useRef(new Set());

  // Fetch cybersecurity news on mount and whenever the user clicks Refresh or Retry
  useEffect(() => {
    // AbortController cancels in-flight fetch on unmount or timeout
    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 8000);

    const fetchCybersecurityNews = async () => {
      setIsLoadingNews(true);
      setNewsError(null);

      try {
        // Call the public REST API using fetch() with async/await, GET method, and no-store cache
        const response = await fetch(CYBERSECURITY_NEWS_API_URL, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });

        // Handle HTTP errors (e.g., 404, 500) explicitly
        if (!response.ok) {
          throw new Error(`Failed to fetch cybersecurity news (HTTP ${response.status})`);
        }

        const data = await response.json();

        // Deduplicate, sort newest-first, and select the next batch of latest unique stories
        const uniqueArticles = deduplicateAndSortNews(data?.hits);
        const articlesToDisplay = selectNextNewsBatch(
          uniqueArticles,
          shownArticleIdsRef.current
        );
        setNews(articlesToDisplay);
      } catch (error) {
        if (error.name === "AbortError" && !timedOut) {
          return;
        }
        setNewsError(
          timedOut
            ? "Cybersecurity news request timed out. Please retry."
            : error.message || "Unable to load cybersecurity news right now. Please try again."
        );
      } finally {
        clearTimeout(timeoutId);
        // Avoid updating loading state on clean unmount abort
        if (!controller.signal.aborted || timedOut) {
          setIsLoadingNews(false);
        }
      }
    };

    fetchCybersecurityNews();

    // Cleanup function: abort pending API request when component unmounts
    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [newsRetryCount]);

  // Trigger a fresh API request when the user clicks Refresh or Retry
  const handleRetryNews = () => {
    setNewsRetryCount((prev) => prev + 1);
  };

  // Command Scanner
  const detectCommand = () => {
    if (!command.trim()) return;

    const text = command.toLowerCase();

    let status = "Safe";
    let risk = "Low";
    let reason = "No dangerous pattern detected.";

    if (
      text.includes("rm -rf") ||
      text.includes("del /f") ||
      text.includes("format c:") ||
      text.includes("shutdown")
    ) {
      status = "Dangerous";
      risk = "High";
      reason = "This command can cause data loss, destructive disk operations, or system shutdown.";
    } else if (
      text.includes("chmod 777") ||
      text.includes("sudo") ||
      text.includes("taskkill")
    ) {
      status = "Review";
      risk = "Medium";
      reason = "This command modifies permissions, requests root privileges, or forcefully terminates processes.";
    }

    const scan = {
      command: command.trim(),
      status,
      risk,
      reason,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    };

    setResult(scan);

    const newScore =
      status === "Dangerous"
        ? Math.max(score - 10, 0)
        : status === "Review"
        ? Math.max(score - 5, 0)
        : score;

    setScore(newScore);
    try {
      localStorage.setItem("securityScore", newScore.toString());
    } catch {
      // ignore storage write errors
    }

    const newHistory = [scan, ...history].slice(0, 10);
    setHistory(newHistory);
    try {
      localStorage.setItem("commandHistory", JSON.stringify(newHistory));
    } catch {
      // ignore storage write errors
    }

    setCommand("");
  };

  const highRiskCount = history.filter((item) => item.status === "Dangerous" || item.risk === "High").length;

  return (
    <div className="max-w-7xl mx-auto w-full min-w-0">
      <div className="w-full space-y-6">
        <PageHeader 
          title="Command Center"
          description="Detect and review potentially risky terminal and shell commands."
          icon={<FiShield />}
        >
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 shadow-sm">
            <span className="h-2.5 w-2.5 rounded-full bg-success animate-pulse" />
            <span className="text-xs font-semibold text-text-secondary">
              Command Shield Active
            </span>
          </div>
        </PageHeader>

        {/* 4 Stat Cards */}
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 w-full min-w-0">
          <StatCard
            icon={<FiShield size={20} />}
            label="Security Score"
            value={`${score}/100`}
            sub="Current security rating"
            color="cyan"
          />

          <StatCard
            icon={<FiAlertTriangle size={20} />}
            label="Threat Level"
            value={
              score >= 80
                ? "Low"
                : score >= 50
                ? "Medium"
                : "High"
            }
            sub="Based on recent command scans"
            color={score >= 80 ? "green" : score >= 50 ? "amber" : "red"}
          />

          <StatCard
            icon={<FiSearch size={20} />}
            label="Commands Scanned"
            value={history.length}
            sub="Recent command checks"
            color="blue"
          />

          <StatCard
            icon={<FiAlertOctagon size={20} />}
            label="High Risk"
            value={highRiskCount}
            sub="Dangerous commands detected"
            color="red"
          />
        </div>

        {/* Command Scanner */}
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-lg">
              🔍 
            </div>
            <div>
              <h2 className="text-lg font-semibold text-text-primary">
                Command Scanner
              </h2>
              <p className="text-xs text-text-secondary">
                Analyze bash, powershell, or shell commands before execution
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  detectCommand();
                }
              }}
              placeholder="Example: rm -rf /var/log or sudo chmod 777"
              className="flex-1 rounded-xl border border-border bg-bg px-4 py-3 font-mono text-sm text-text-primary outline-none transition focus:border-accent/50"
            />

            <Button
              onClick={detectCommand}
            >
              Scan Command
            </Button>
          </div>

          <p className="mt-3 text-xs text-text-secondary">
            Press Enter or click Scan Command to analyze risk patterns.
          </p>
        </div>

        {/* Scan Result */}
        {result && (
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-text-primary">
                  Scan Result
                </h2>
                <p className="mt-1 text-xs text-text-secondary">
                  Latest command security analysis
                </p>
              </div>

              <span
                className={`rounded-full px-3.5 py-1 text-xs font-bold ${
                  result.status === "Dangerous"
                    ? "bg-danger/10 text-danger border border-danger/30"
                    : result.status === "Review"
                    ? "bg-warning/10 text-warning border border-warning/30"
                    : "bg-success/10 text-success border border-success/30"
                }`}
              >
                {result.status}
              </span>
            </div>

            <div className="mt-4 rounded-xl border border-border bg-bg p-4">
              <p className="break-all font-mono text-sm text-text-primary font-semibold">
                <span className="text-primary">$</span> {result.command}
              </p>
            </div>

            <div className="mt-4 grid gap-4 grid-cols-1 sm:grid-cols-2 w-full min-w-0">
              <div className="rounded-xl border border-border bg-bg p-4">
                <p className="text-xs font-medium text-text-secondary">
                  Risk Level
                </p>
                <p
                  className={`mt-2 text-xl font-bold ${
                    result.risk === "High"
                      ? "text-danger"
                      : result.risk === "Medium"
                      ? "text-warning"
                      : "text-success"
                  }`}
                >
                  {result.risk}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-bg p-4">
                <p className="text-xs font-medium text-text-secondary">
                  Analysis Reasoning
                </p>
                <p className="mt-2 text-sm text-text-primary">
                  {result.reason}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Score & Weekly Threat Analytics Chart */}
        <div className="grid gap-6 grid-cols-1 lg:grid-cols-3 w-full min-w-0">
          {/* Security Score Display Card */}
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-text-primary">
                  Security Score
                </h2>
                <p className="mt-1 text-xs text-text-secondary">
                  Overall system protection rating
                </p>
              </div>
              <span className="text-2xl">🛡️</span>
            </div>

            <div className="my-6 text-center">
              <p className="text-6xl font-extrabold text-accent tracking-tight">
                {score}
              </p>
              <p className="mt-1 text-xs uppercase tracking-widest text-text-secondary">
                OUT OF 100
              </p>

              <div className="mt-6 h-3 overflow-hidden rounded-full bg-bg border border-border">
                <div
                  className={`h-full transition-all duration-500 ${
                    score >= 80
                      ? "bg-success"
                      : score >= 50
                      ? "bg-warning"
                      : "bg-danger"
                  }`}
                  style={{
                    width: `${Math.min(Math.max(score, 0), 100)}%`,
                  }}
                />
              </div>

              <p className="mt-5 text-sm font-semibold">
                {score >= 80
                  ? "🟢 Good Security Posture"
                  : score >= 50
                  ? "🟡 Security Review Recommended"
                  : "🔴 Critical Risk Detected"}
              </p>
            </div>

            <p className="text-xs text-center text-text-secondary">
              Score dynamically adjusts based on detected high-risk commands.
            </p>
          </div>

          {/* Weekly Threat Analytics Recharts */}
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm lg:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-text-primary">
                  📊 Threat Analytics
                </h2>
                <p className="mt-1 text-xs text-text-secondary">
                  Weekly command threat activity
                </p>
              </div>
              <span className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-1.5 text-xs font-semibold text-danger">
                Last 7 Days
              </span>
            </div>

            <div className="mt-6 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={initialWeeklyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="threatAreaGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--color-danger)" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="var(--color-danger)" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="day"
                    stroke="var(--color-text-muted)"
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                  />
                  <YAxis
                    stroke="var(--color-text-muted)"
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--color-surface)",
                      border: "1px solid var(--color-border)",
                      borderRadius: "12px",
                      color: "var(--color-text-primary)",
                      fontSize: "12px",
                    }}
                    labelStyle={{ color: "var(--color-text-secondary)" }}
                  />
                  <Area
                    type="monotone"
                    dataKey="threats"
                    stroke="var(--color-danger)"
                    strokeWidth={2.5}
                    fill="url(#threatAreaGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Scan History */}
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-text-primary">
                🕒 Scan History
              </h2>
              <p className="mt-1 text-xs text-text-secondary">
                Recently analyzed command logs
              </p>
            </div>

            <span className="rounded-lg border border-border bg-bg px-3 py-1.5 text-xs text-text-secondary">
              {history.length} {history.length === 1 ? "scan" : "scans"}
            </span>
          </div>

          {history.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-border p-8 text-center">
              <p className="text-3xl">🔍</p>
              <p className="mt-3 text-sm text-text-secondary">
                No commands scanned yet. Enter a command above to analyze.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {history.map((item, index) => (
                <div
                  key={index}
                  className="rounded-xl border border-border bg-bg p-4 transition hover:border-border-hover"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <p className="break-all font-mono text-sm text-text-primary font-semibold">
                        <span className="text-primary">$</span> {item.command}
                      </p>
                      <p className="mt-1 text-xs text-text-secondary">
                        {item.reason} • <span className="text-text-muted">{item.time}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-3 self-start sm:self-auto">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          item.risk === "High"
                            ? "bg-danger/10 text-danger border border-danger/30"
                            : item.risk === "Medium"
                            ? "bg-warning/10 text-warning border border-warning/30"
                            : "bg-success/10 text-success border border-success/30"
                        }`}
                      >
                        {item.risk} Risk
                      </span>

                      <span className="text-xs font-medium text-text-secondary">
                        {item.status}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Cybersecurity News Section */}
        <Card as="section" className="shadow-sm" aria-label="Cybersecurity News">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
                <FiGlobe size={20} />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-text-primary">
                  Cybersecurity News
                </h2>
                <p className="text-xs text-text-secondary">
                  Latest cybersecurity stories and security updates
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 self-start sm:self-auto">
              {!isLoadingNews && !newsError && news.length > 0 && (
                <span className="rounded-lg border border-border bg-bg px-3 py-1.5 text-xs text-text-secondary">
                  {news.length} {news.length === 1 ? "article" : "articles"}
                </span>
              )}
              <Button
                variant="outline"
                size="sm"
                icon={FiRefreshCw}
                onClick={handleRetryNews}
                isLoading={isLoadingNews}
                aria-label="Refresh cybersecurity news"
              >
                Refresh
              </Button>
            </div>
          </div>

          {/* 1. Loading State */}
          {isLoadingNews && (
            <div className="mt-6 rounded-2xl border border-dashed border-border p-10 text-center">
              <Loader size="md" label="Loading latest cybersecurity news..." />
            </div>
          )}

          {/* 2. Error State */}
          {!isLoadingNews && newsError && (
            <div
              className="mt-6 rounded-2xl border border-danger/30 bg-danger/10 p-6 text-center"
              role="alert"
            >
              <FiAlertCircle className="mx-auto text-danger" size={28} />
              <p className="mt-3 text-sm font-semibold text-text-primary">
                Unable to fetch cybersecurity news
              </p>
              <p className="mt-1 text-xs text-text-secondary">{newsError}</p>
              <div className="mt-4 flex justify-center">
                <Button
                  variant="danger"
                  size="sm"
                  icon={FiRefreshCw}
                  onClick={handleRetryNews}
                >
                  Retry
                </Button>
              </div>
            </div>
          )}

          {/* 3. Empty State */}
          {!isLoadingNews && !newsError && news.length === 0 && (
            <div className="mt-6 rounded-2xl border border-dashed border-border p-8 text-center">
              <FiInbox className="mx-auto text-text-muted" size={28} />
              <p className="mt-3 text-sm font-medium text-text-primary">
                No cybersecurity news available right now.
              </p>
              <p className="mt-1 text-xs text-text-secondary">
                Try refreshing to check for new cybersecurity stories.
              </p>
              <div className="mt-4 flex justify-center">
                <Button
                  variant="outline"
                  size="sm"
                  icon={FiRefreshCw}
                  onClick={handleRetryNews}
                >
                  Retry
                </Button>
              </div>
            </div>
          )}

          {/* 4. Success State */}
          {!isLoadingNews && !newsError && news.length > 0 && (
            <div className="mt-5 grid gap-4 grid-cols-1 md:grid-cols-2">
              {news.map((article, index) => {
                const title =
                  article.title || article.story_title || "Untitled Cybersecurity Article";
                const articleUrl =
                  article.url ||
                  article.story_url ||
                  (article.objectID
                    ? `https://news.ycombinator.com/item?id=${article.objectID}`
                    : "https://news.ycombinator.com");
                const author = article.author || "Unknown";
                const formattedDate = article.created_at
                  ? formatDate(article.created_at)
                  : "Unknown date";

                let sourceHost = "news.ycombinator.com";
                try {
                  sourceHost = new URL(articleUrl).hostname.replace(/^www\./, "");
                } catch {
                  // Fallback to default host label if URL parsing fails
                }

                return (
                  <article
                    key={article.objectID || `${title}-${index}`}
                    className="rounded-xl border border-border bg-bg p-4 transition hover:border-border-hover flex flex-col justify-between gap-3 min-w-0"
                  >
                    <div className="space-y-2 min-w-0">
                      <a
                        href={articleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-sm font-semibold text-text-primary hover:text-accent transition-colors leading-snug break-words"
                      >
                        {title}
                      </a>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary">
                        <span className="inline-flex items-center gap-1.5">
                          <FiUser size={12} className="text-primary shrink-0" />
                          <span className="truncate">{author}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <FiCalendar size={12} className="text-accent shrink-0" />
                          <span>{formattedDate}</span>
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-text-muted truncate">
                        {sourceHost}
                      </span>
                      <a
                        href={articleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-primary transition-colors shrink-0"
                      >
                        Read Article
                        <FiExternalLink size={13} />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, sub, color }) {
  const colorMap = {
    cyan: "bg-accent/10 text-accent border-accent/20",
    blue: "bg-primary/10 text-primary border-primary/20",
    red: "bg-danger/10 text-danger border-danger/20",
    green: "bg-success/10 text-success border-success/20",
    amber: "bg-warning/10 text-warning border-warning/20",
  };

  return (
    <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-text-secondary">{label}</p>
          <p className="mt-2 text-2xl font-bold text-text-primary">{value}</p>
          <p className="mt-1 text-[11px] text-text-secondary">{sub}</p>
        </div>

        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl border text-base ${
            colorMap[color] || colorMap.cyan
          }`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}


