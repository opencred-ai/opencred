import {
  getInitials,
  normalizeConfidence,
  type Claim,
  type ClaimOutcome,
  type ConfidenceLevel,
  type SubScore,
  type SubScoreKey,
  type Subject,
} from "@/lib/subjects";
import { OG_HEADERS } from "@/app/api/og/shared";

export const CARD_WIDTH = 1040;
export const PERSON_CARD_HEIGHT = 468;
export const CLAIM_CARD_HEIGHT = 604;

export const CARD_HEADERS = OG_HEADERS;

export const CARD_COLORS = {
  bgBase: "#0E0E10",
  cellBg: "rgba(255, 255, 255, 0.038)",
  cellBorder: "rgba(255, 255, 255, 0.085)",
  trayBg: "rgba(255, 255, 255, 0.03)",
  trayBorder: "rgba(255, 255, 255, 0.085)",
  sheetBg: "rgba(255, 255, 255, 0.045)",
  sheetBorder: "rgba(255, 255, 255, 0.075)",
  hairline: "rgba(255, 255, 255, 0.085)",
  avatarBorder: "rgba(255, 255, 255, 0.14)",
  avatarFallbackBg: "#222226",
  inkPrimary: "#F5F5F5",
  inkSecondary: "#D4D4D8",
  inkMuted: "#9A9AA3",
  inkFaint: "#8A8A93",
  good: "#34D399",
  neutral: "#D4D4D8",
  amber: "#F59E0B",
  lowConf: "#7A7A82",
  segTrack: "rgba(255, 255, 255, 0.11)",
} as const;

export const CARD_SUB_SCORE_ORDER: { key: SubScoreKey; label: string }[] = [
  { key: "factual", label: "Factual" },
  { key: "promise", label: "Promises" },
  { key: "prediction", label: "Predictions" },
];

export function isRankedSubject(subject: Subject): boolean {
  if (subject.insufficient_record) return false;
  return normalizeConfidence(subject.confidence) !== "low";
}

export function computeSubjectRank(
  subjects: readonly Subject[],
  targetId: string
): { rank: number; total: number } | null {
  const scored = subjects
    .filter(isRankedSubject)
    .slice()
    .sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));
  const idx = scored.findIndex((s) => s.id === targetId);
  if (idx === -1) return null;
  return { rank: idx + 1, total: scored.length };
}

export function getCardSubScores(
  subScores: Partial<Record<SubScoreKey, SubScore>>
): { key: SubScoreKey; label: string; data: SubScore; confidence: ConfidenceLevel }[] {
  const rows: { key: SubScoreKey; label: string; data: SubScore; confidence: ConfidenceLevel }[] = [];
  for (const item of CARD_SUB_SCORE_ORDER) {
    const data = subScores[item.key];
    if (!data || data.n_resolved <= 0) continue;
    const confidence = normalizeConfidence(data.confidence);
    if (confidence === "low") continue;
    rows.push({ key: item.key, label: item.label, data, confidence });
  }
  return rows;
}

export function getCardScoreColor(
  score: number,
  confidence: ConfidenceLevel = "high"
): string {
  if (confidence === "low") return CARD_COLORS.lowConf;
  if (score >= 75) return CARD_COLORS.good;
  if (score >= 65) return CARD_COLORS.neutral;
  return CARD_COLORS.amber;
}

export function getCardGlowBackground(
  score: number,
  confidence: ConfidenceLevel = "high",
  insufficient = false
): string {
  if (insufficient || confidence === "low") {
    return "radial-gradient(circle at 85% 6%, #1B1B1E 0%, #121213 55%, #0D0D0E 100%)";
  }
  if (score >= 75) {
    return "radial-gradient(circle at 85% 6%, #13221A 0%, #121213 55%, #0D0D0E 100%)";
  }
  if (score >= 65) {
    return "radial-gradient(circle at 85% 6%, #1C1C20 0%, #121213 55%, #0D0D0E 100%)";
  }
  return "radial-gradient(circle at 85% 6%, #201A13 0%, #121213 55%, #0D0D0E 100%)";
}

export function getCardOutcomeMeta(outcome: ClaimOutcome): {
  label: string;
  color: string;
  fillScore: number;
} {
  switch (outcome) {
    case "true":
      return { label: "Resolved true", color: CARD_COLORS.good, fillScore: 100 };
    case "mostly_true":
      return { label: "Mostly true", color: CARD_COLORS.good, fillScore: 75 };
    case "mixed":
      return { label: "Mixed", color: CARD_COLORS.inkMuted, fillScore: 50 };
    case "mostly_false":
      return { label: "Mostly false", color: CARD_COLORS.amber, fillScore: 25 };
    case "false":
      return { label: "Resolved false", color: CARD_COLORS.amber, fillScore: 10 };
  }
}

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

function scorePiePath(score: number): string {
  const share = Math.max(0.06, Math.min(0.999, score / 100));
  const angle = share * 2 * Math.PI;
  const x = roundCoord(7 + 3.5 * Math.sin(angle));
  const y = roundCoord(7 - 3.5 * Math.cos(angle));
  return `M7 7V3.5A3.5 3.5 0 ${share > 0.5 ? 1 : 0} 1 ${x} ${y}Z`;
}

export function truncateText(text: string, maxLen: number): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  const slice = cleaned.slice(0, maxLen - 3);
  const lastSpace = slice.lastIndexOf(" ");
  const boundary =
    lastSpace > Math.floor(maxLen * 0.6) ? slice.slice(0, lastSpace) : slice;
  return `${boundary.replace(/[,;:\s]+$/, "")}...`;
}

export function stripEvidenceTags(text: string): string {
  return text
    .replace(/\s*\((?:E\d+(?:\s*,\s*E\d+)*)\)/g, "")
    .replace(/\s*\[(?:E\d+(?:\s*,\s*E\d+)*)\]/g, "")
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function summarizeClaimEvidence(claim: Claim, maxLen = 155): string {
  const cleaned = stripEvidenceTags(claim.rationale || "");
  if (cleaned) {
    // Prefer the first 1-2 sentences if they fit cleanly without cutting mid-thought.
    const sentences = cleaned.split(/(?<=[.!?])\s+/);
    let summary = sentences[0] ?? cleaned;
    if (
      sentences.length > 1 &&
      summary.length < 78 &&
      summary.length + 1 + sentences[1].length <= maxLen
    ) {
      summary = `${summary} ${sentences[1]}`;
    }
    return truncateText(summary, maxLen);
  }
  const first = claim.evidence[0];
  if (first?.title) return truncateText(first.title, maxLen);
  return "Checked against public sources.";
}

export function CardScoreRing({
  score,
  confidence = "high",
  size = 52,
  colorOverride,
}: {
  score: number;
  confidence?: ConfidenceLevel;
  size?: number;
  colorOverride?: string;
}) {
  const color = colorOverride ?? getCardScoreColor(score, confidence);
  const isLow = confidence === "low";
  const isMedium = confidence === "medium";

  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <circle
        cx="7"
        cy="7"
        r="5.5"
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeDasharray={isMedium || isLow ? "2.45 1.87" : undefined}
        strokeOpacity={isLow ? 0.65 : isMedium ? 0.9 : 1}
      />
      {!isLow &&
        (score >= 99.5 ? (
          <circle
            cx="7"
            cy="7"
            r="3.5"
            fill={color}
            fillOpacity={isMedium ? 0.82 : 1}
          />
        ) : (
          <path
            d={scorePiePath(score)}
            fill={color}
            fillOpacity={isMedium ? 0.82 : 1}
          />
        ))}
    </svg>
  );
}

export function CardAvatar({
  src,
  name,
  size = 80,
}: {
  src: string | null;
  name: string;
  size?: number;
}) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: "9999px",
          objectFit: "cover",
          border: `2px solid ${CARD_COLORS.avatarBorder}`,
          flexShrink: 0,
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: "9999px",
        backgroundColor: CARD_COLORS.avatarFallbackBg,
        border: `2px solid ${CARD_COLORS.avatarBorder}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: `${Math.round(size * 0.36)}px`,
        fontWeight: 500,
        color: CARD_COLORS.inkSecondary,
        flexShrink: 0,
      }}
    >
      {getInitials(name)}
    </div>
  );
}

export function CardHeader({
  subject,
  avatarUri,
  subtitle,
  rank,
}: {
  subject: Subject;
  avatarUri: string | null;
  subtitle: string;
  rank: { rank: number; total: number } | null;
}) {
  const confidence = normalizeConfidence(subject.confidence);
  const showScore = !subject.insufficient_record && confidence !== "low";
  const scoreColor = getCardScoreColor(subject.score, confidence);
  const roundedScore = Math.round(subject.score);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "24px",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: "22px",
          minWidth: 0,
          flex: 1,
        }}
      >
        <CardAvatar src={avatarUri} name={subject.name} size={80} />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            minWidth: 0,
          }}
        >
          <span
            style={{
              fontSize: "32px",
              fontWeight: 500,
              lineHeight: "38px",
              letterSpacing: "-0.02em",
              color: CARD_COLORS.inkPrimary,
            }}
          >
            {subject.name}
          </span>
          <span
            style={{
              fontSize: "23px",
              fontWeight: 400,
              lineHeight: "30px",
              color: CARD_COLORS.inkFaint,
            }}
          >
            {subtitle}
          </span>
        </div>
      </div>

      {showScore ? (
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: "20px",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: "3px",
            }}
          >
            <span
              style={{
                fontSize: "21px",
                fontWeight: 500,
                lineHeight: "26px",
                color: CARD_COLORS.inkMuted,
              }}
            >
              Credibility
            </span>
            {rank ? (
              <span
                style={{
                  fontSize: "22px",
                  fontWeight: 500,
                  lineHeight: "28px",
                  color: scoreColor,
                }}
              >
                {`#${rank.rank} of ${rank.total}`}
              </span>
            ) : null}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: "14px",
            }}
          >
            <CardScoreRing
              score={subject.score}
              confidence={confidence}
              size={52}
            />
            <span
              style={{
                fontSize: "64px",
                fontWeight: 500,
                lineHeight: "64px",
                letterSpacing: "-0.03em",
                color: "#FFFFFF",
              }}
            >
              {roundedScore}
            </span>
          </div>
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            gap: "3px",
            flexShrink: 0,
          }}
        >
          <span
            style={{
              fontSize: "24px",
              fontWeight: 500,
              color: CARD_COLORS.inkSecondary,
            }}
          >
            {subject.insufficient_record
              ? "Insufficient record"
              : "Low confidence"}
          </span>
          <span
            style={{
              fontSize: "19px",
              fontWeight: 400,
              color: CARD_COLORS.inkFaint,
            }}
          >
            {`${subject.n_resolved} resolved ${subject.n_resolved === 1 ? "claim" : "claims"}`}
          </span>
        </div>
      )}
    </div>
  );
}

export function CardFooter({ slug }: { slug: string }) {
  return (
    <div
      style={{
        borderTop: `1px solid ${CARD_COLORS.hairline}`,
        paddingTop: "24px",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: "12px",
        }}
      >
        <svg width="26" height="26" viewBox="0 0 20 20" fill="none">
          <circle
            cx="10"
            cy="10"
            r="8.25"
            fill="none"
            stroke="#F2F2F2"
            strokeWidth="1.6"
          />
          <path d="M10 10V4.5A5.5 5.5 0 1 1 6.2 14Z" fill="#F2F2F2" />
        </svg>
        <span
          style={{
            fontSize: "23px",
            fontWeight: 500,
            lineHeight: "28px",
            color: CARD_COLORS.inkSecondary,
          }}
        >
          {`opencred.ai/${slug}`}
        </span>
      </div>
    </div>
  );
}

export function TenSegmentBar({
  score,
  activeColor,
}: {
  score: number;
  activeColor: string;
}) {
  const filled = Math.max(0, Math.min(10, Math.round(score / 10)));
  const pills = Array.from({ length: 10 }, (_, idx) => idx < filled);
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        gap: "6px",
        width: "100%",
      }}
    >
      {pills.map((active, idx) => (
        <div
          key={idx}
          style={{
            flex: 1,
            height: "10px",
            borderRadius: "9999px",
            backgroundColor: active ? activeColor : CARD_COLORS.segTrack,
          }}
        />
      ))}
    </div>
  );
}
