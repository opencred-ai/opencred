import { ImageResponse } from "next/og";
import {
  formatRange,
  getAllSubjects,
  normalizeConfidence,
  resolveSubjectParam,
} from "@/lib/subjects";
import { getLiveSubjects, resolveLiveSubjectParam } from "@/lib/live-subjects";
import {
  getInterFontOptions,
  loadAvatarDataUri,
  loadInterFonts,
} from "@/app/api/og/shared";
import {
  CARD_COLORS,
  CARD_HEADERS,
  CARD_WIDTH,
  CardFooter,
  CardHeader,
  PERSON_CARD_HEIGHT,
  TenSegmentBar,
  computeSubjectRank,
  getCardGlowBackground,
  getCardScoreColor,
  getCardSubScores,
} from "../shared";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const liveResolved = await resolveLiveSubjectParam(slug).catch(() => null);
  const resolved = liveResolved ?? resolveSubjectParam(slug);

  if (!resolved) {
    return new Response("Not found", { status: 404 });
  }

  const { subject } = resolved;
  const [fonts, avatarUri, allSubjects] = await Promise.all([
    loadInterFonts(),
    loadAvatarDataUri(subject.avatar),
    getLiveSubjects().catch(() => getAllSubjects()),
  ]);

  const confidence = normalizeConfidence(subject.confidence);
  const showScore = !subject.insufficient_record && confidence !== "low";
  const rank = showScore ? computeSubjectRank(allSubjects, subject.id) : null;
  const subScores = showScore ? getCardSubScores(subject.sub_scores) : [];
  const bg = getCardGlowBackground(
    subject.score,
    confidence,
    Boolean(subject.insufficient_record)
  );

  const claimCountLabel = `${subject.n_resolved} ${
    subject.n_resolved === 1 ? "claim" : "claims"
  } checked`;

  const hasRange =
    showScore &&
    Array.isArray(subject.interval_80) &&
    subject.interval_80.length === 2 &&
    Number.isFinite(subject.interval_80[0]) &&
    Number.isFinite(subject.interval_80[1]);

  const lowPct = hasRange
    ? Math.max(0, Math.min(100, subject.interval_80[0]))
    : 0;
  const highPct = hasRange
    ? Math.max(lowPct, Math.min(100, subject.interval_80[1]))
    : 100;
  const scorePct = Math.max(0, Math.min(100, subject.score));

  return new ImageResponse(
    (
      <div
        style={{
          width: `${CARD_WIDTH}px`,
          height: `${PERSON_CARD_HEIGHT}px`,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "40px 44px 32px",
          backgroundColor: CARD_COLORS.bgBase,
          backgroundImage: bg,
          color: CARD_COLORS.inkPrimary,
          fontFamily: "Inter",
        }}
      >
        <CardHeader
          subject={subject}
          avatarUri={avatarUri}
          subtitle={claimCountLabel}
          rank={rank}
        />

        {subScores.length > 0 ? (
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              gap: "20px",
              width: "100%",
            }}
          >
            {subScores.map((item) => {
              const color = getCardScoreColor(item.data.score, item.confidence);
              const valColor =
                item.data.score >= 75
                  ? CARD_COLORS.good
                  : item.data.score >= 65
                    ? "#E4E4E7"
                    : CARD_COLORS.amber;
              return (
                <div
                  key={item.key}
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    gap: "18px",
                    padding: "22px 24px",
                    borderRadius: "20px",
                    backgroundColor: CARD_COLORS.cellBg,
                    border: `1px solid ${CARD_COLORS.cellBorder}`,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "row",
                      alignItems: "baseline",
                      justifyContent: "space-between",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "23px",
                        fontWeight: 400,
                        lineHeight: "28px",
                        color: "#A1A1AA",
                      }}
                    >
                      {item.label}
                    </span>
                    <span
                      style={{
                        fontSize: "32px",
                        fontWeight: 500,
                        lineHeight: "34px",
                        letterSpacing: "-0.02em",
                        color: valColor,
                      }}
                    >
                      {Math.round(item.data.score)}
                    </span>
                  </div>
                  <TenSegmentBar score={item.data.score} activeColor={color} />
                </div>
              );
            })}
          </div>
        ) : hasRange ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "18px",
              padding: "24px 26px",
              borderRadius: "20px",
              backgroundColor: CARD_COLORS.cellBg,
              border: `1px solid ${CARD_COLORS.cellBorder}`,
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span
                style={{
                  fontSize: "22px",
                  fontWeight: 400,
                  color: "#A1A1AA",
                }}
              >
                80% range
              </span>
              <span
                style={{
                  fontSize: "24px",
                  fontWeight: 500,
                  color: CARD_COLORS.inkPrimary,
                }}
              >
                {formatRange(subject.interval_80)}
              </span>
            </div>
            <div
              style={{
                position: "relative",
                width: "100%",
                height: "10px",
                borderRadius: "9999px",
                backgroundColor: CARD_COLORS.segTrack,
                display: "flex",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: `${lowPct}%`,
                  width: `${Math.max(4, highPct - lowPct)}%`,
                  top: "0px",
                  height: "10px",
                  borderRadius: "9999px",
                  backgroundColor: "rgba(255, 255, 255, 0.32)",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: `${scorePct}%`,
                  top: "-4px",
                  width: "4px",
                  height: "18px",
                  borderRadius: "9999px",
                  backgroundColor: "#FFFFFF",
                }}
              />
            </div>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              padding: "24px 26px",
              borderRadius: "20px",
              backgroundColor: CARD_COLORS.cellBg,
              border: `1px solid ${CARD_COLORS.cellBorder}`,
              fontSize: "22px",
              color: CARD_COLORS.inkMuted,
            }}
          >
            {subject.insufficient_record
              ? "Fewer than 5 resolved claims. No score is shown yet."
              : "Confidence is too low to show a score yet."}
          </div>
        )}

        <CardFooter slug={subject.slug} />
      </div>
    ),
    {
      width: CARD_WIDTH,
      height: PERSON_CARD_HEIGHT,
      fonts: getInterFontOptions(fonts),
      headers: CARD_HEADERS,
    }
  );
}
