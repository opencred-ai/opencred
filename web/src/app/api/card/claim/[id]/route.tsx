import { ImageResponse } from "next/og";
import {
  formatShortDate,
  getAllSubjects,
  normalizeConfidence,
  type Claim,
  type SubScoreKey,
  type Subject,
} from "@/lib/subjects";
import { getLiveSubjects } from "@/lib/live-subjects";
import {
  getInterFontOptions,
  loadAvatarDataUri,
  loadInterFonts,
} from "@/app/api/og/shared";
import {
  CARD_COLORS,
  CARD_HEADERS,
  CARD_WIDTH,
  CLAIM_CARD_HEIGHT,
  CardFooter,
  CardHeader,
  CardScoreRing,
  computeSubjectRank,
  getCardGlowBackground,
  getCardOutcomeMeta,
  getCardScoreColor,
  summarizeClaimEvidence,
  truncateText,
} from "../../shared";

const CLAIM_TYPE_LABELS: Record<Claim["type"], { singular: string; plural: string; subKey: SubScoreKey }> = {
  factual: { singular: "Factual", plural: "Factual", subKey: "factual" },
  promise: { singular: "Promise", plural: "Promises", subKey: "promise" },
  prediction: { singular: "Prediction", plural: "Predictions", subKey: "prediction" },
};

function findClaimInSubjects(
  subjects: readonly Subject[],
  rawId: string
): { subject: Subject; claim: Claim } | null {
  const target = decodeURIComponent(rawId).trim();
  if (!target) return null;
  for (const subject of subjects) {
    const claim = subject.claims.find((c) => c.id === target);
    if (claim) return { subject, claim };
  }
  return null;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const allSubjects = await getLiveSubjects().catch(() => getAllSubjects());
  const found =
    findClaimInSubjects(allSubjects, id) ??
    findClaimInSubjects(getAllSubjects(), id);

  if (!found) {
    return new Response("Not found", { status: 404 });
  }

  const { subject, claim } = found;
  const [fonts, avatarUri] = await Promise.all([
    loadInterFonts(),
    loadAvatarDataUri(subject.avatar),
  ]);

  const confidence = normalizeConfidence(subject.confidence);
  const showScore = !subject.insufficient_record && confidence !== "low";
  const rank = showScore ? computeSubjectRank(allSubjects, subject.id) : null;
  const bg = getCardGlowBackground(
    subject.score,
    confidence,
    Boolean(subject.insufficient_record)
  );

  const saidDate = formatShortDate(claim.said_on) || subject.role;
  const rawQuote = (claim.quote || claim.proposition).trim();
  const displayQuote = truncateText(rawQuote, 140);
  const quoteFontSize = displayQuote.length > 105 ? "31px" : "34px";
  const quoteLineHeight = displayQuote.length > 105 ? "43px" : "47px";

  const outcome = getCardOutcomeMeta(claim.outcome);
  const evidenceSummary = summarizeClaimEvidence(claim, 155);

  const typeInfo = CLAIM_TYPE_LABELS[claim.type] ?? CLAIM_TYPE_LABELS.factual;
  const catSub = subject.sub_scores[typeInfo.subKey];
  const catConf = catSub ? normalizeConfidence(catSub.confidence) : "low";
  const showCatScore = Boolean(catSub && catSub.n_resolved > 0 && catConf !== "low");
  const catScoreColor =
    showCatScore && catSub ? getCardScoreColor(catSub.score, catConf) : CARD_COLORS.inkMuted;

  return new ImageResponse(
    (
      <div
        style={{
          width: `${CARD_WIDTH}px`,
          height: `${CLAIM_CARD_HEIGHT}px`,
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
          subtitle={saidDate}
          rank={rank}
        />

        <span
          style={{
            fontSize: quoteFontSize,
            fontWeight: 500,
            lineHeight: quoteLineHeight,
            letterSpacing: "-0.02em",
            color: CARD_COLORS.inkPrimary,
          }}
        >
          {`\u201C${displayQuote}\u201D`}
        </span>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            backgroundColor: CARD_COLORS.trayBg,
            border: `1px solid ${CARD_COLORS.trayBorder}`,
            borderRadius: "24px",
            padding: "8px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "10px 20px 12px",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: "14px",
              }}
            >
              <CardScoreRing
                score={outcome.fillScore}
                confidence="high"
                size={28}
                colorOverride={outcome.color}
              />
              <span
                style={{
                  fontSize: "25px",
                  fontWeight: 500,
                  lineHeight: "30px",
                  color: outcome.color,
                }}
              >
                {outcome.label}
              </span>
            </div>

            {showCatScore && catSub ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "baseline",
                  gap: "8px",
                }}
              >
                <span
                  style={{
                    fontSize: "23px",
                    fontWeight: 400,
                    color: CARD_COLORS.inkMuted,
                  }}
                >
                  {typeInfo.plural}
                </span>
                <span
                  style={{
                    fontSize: "24px",
                    fontWeight: 500,
                    color: catScoreColor,
                  }}
                >
                  {Math.round(catSub.score)}
                </span>
              </div>
            ) : (
              <span
                style={{
                  fontSize: "22px",
                  fontWeight: 400,
                  color: CARD_COLORS.inkMuted,
                }}
              >
                {typeInfo.singular}
              </span>
            )}
          </div>

          <div
            style={{
              display: "flex",
              backgroundColor: CARD_COLORS.sheetBg,
              border: `1px solid ${CARD_COLORS.sheetBorder}`,
              borderRadius: "16px",
              padding: "20px 24px",
            }}
          >
            <span
              style={{
                fontSize: "25px",
                fontWeight: 400,
                lineHeight: "35px",
                color: CARD_COLORS.inkSecondary,
              }}
            >
              {evidenceSummary}
            </span>
          </div>
        </div>

        <CardFooter slug={subject.slug} />
      </div>
    ),
    {
      width: CARD_WIDTH,
      height: CLAIM_CARD_HEIGHT,
      fonts: getInterFontOptions(fonts),
      headers: CARD_HEADERS,
    }
  );
}
