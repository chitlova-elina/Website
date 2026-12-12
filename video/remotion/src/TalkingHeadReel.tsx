import React from "react";
import {
  AbsoluteFill,
  Html5Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig
} from "remotion";

export type CaptionCue = {
  startMs: number;
  endMs: number;
  text: string;
};

export type SfxCue = {
  src: string;
  fromFrame: number;
  volume?: number;
};

export type TalkingHeadProps = {
  baseVideo: string;
  durationInFrames: number;
  graphicsDir: string;
  graphicsFrameCount: number;
  graphicsFromFrame: number;
  brollVideo?: string;
  brollFromFrame?: number;
  brollDurationInFrames?: number;
  pipVideo?: string;
  pipFromFrame?: number;
  pipDurationInFrames?: number;
  pipStartSeconds?: number;
  captions: CaptionCue[];
  sfx: SfxCue[];
  palette: {
    accent: string;
    text: string;
    bg: string;
  };
  exportId?: string;
};

export const defaultTalkingHeadProps: TalkingHeadProps = {
  baseVideo: "",
  durationInFrames: 300,
  graphicsDir: "",
  graphicsFrameCount: 0,
  graphicsFromFrame: 0,
  captions: [],
  sfx: [],
  palette: { accent: "#80B7FF", text: "#FFFFFF", bg: "#10285E" }
};

function padFrame(n: number) {
  return String(n).padStart(6, "0");
}

function mediaSrc(p: string) {
  return String(p || "").trim();
}

const Captions: React.FC<{
  captions: CaptionCue[];
  accent: string;
  text: string;
}> = ({ captions, accent, text }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tMs = (frame / fps) * 1000;
  const cue = captions.find((c, i) => {
    const next = captions[i + 1];
    const end = next ? Math.min(c.endMs + 80, next.startMs) : c.endMs;
    return tMs >= c.startMs && tMs < end;
  });
  if (!cue) return null;
  const rel = tMs - cue.startMs;
  const words = cue.text.split(/\s+/).filter(Boolean);
  const active = Math.min(
    words.length - 1,
    Math.max(0, Math.floor((rel / Math.max(200, cue.endMs - cue.startMs)) * words.length))
  );
  return (
    <div
      style={{
        position: "absolute",
        top: 1480,
        left: 60,
        width: 960,
        textAlign: "center",
        pointerEvents: "none"
      }}
    >
      <span
        style={{
          display: "inline-block",
          maxWidth: 960,
          padding: "14px 22px",
          borderRadius: 16,
          background: "rgba(6,12,24,0.78)",
          color: text,
          fontWeight: 700,
          fontSize: 48,
          lineHeight: 1.2,
          letterSpacing: -0.5,
          fontFamily: "Manrope, Bahnschrift, sans-serif",
          boxShadow: "0 4px 18px #0006"
        }}
      >
        {words.map((w, i) => (
          <span key={`${i}-${w}`} style={{ color: i === active ? accent : text, marginRight: 10 }}>
            {w}
          </span>
        ))}
      </span>
    </div>
  );
};

const GraphicsOverlay: React.FC<{
  dir: string;
  count: number;
}> = ({ dir, count }) => {
  const frame = useCurrentFrame();
  if (!dir || count <= 0) return null;
  const idx = Math.min(count, Math.max(1, frame + 1));
  const base = mediaSrc(dir).replace(/\/$/, "");
  const src = `${base}/frame_${padFrame(idx)}.png`;
  return <Img src={src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
};

export const TalkingHeadReel: React.FC<TalkingHeadProps> = (props) => {
  const {
    baseVideo,
    graphicsDir,
    graphicsFrameCount,
    graphicsFromFrame,
    brollVideo,
    brollFromFrame = 0,
    brollDurationInFrames = 0,
    pipVideo,
    pipFromFrame = 0,
    pipDurationInFrames = 0,
    pipStartSeconds = 0,
    captions,
    sfx,
    palette
  } = props;
  const frame = useCurrentFrame();
  const fade = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" });
  const base = mediaSrc(baseVideo);
  const broll = mediaSrc(brollVideo || "");
  const pip = mediaSrc(pipVideo || brollVideo || "");
  const accent = palette?.accent || "#80B7FF";

  return (
    <AbsoluteFill style={{ background: "#070c16", opacity: fade }}>
      {base ? (
        <OffthreadVideo src={base} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : null}

      {broll && brollDurationInFrames > 0 ? (
        <Sequence from={brollFromFrame} durationInFrames={brollDurationInFrames} name="B-roll">
          <OffthreadVideo
            src={broll}
            muted
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </Sequence>
      ) : null}

      {pip && pipDurationInFrames > 0 ? (
        <Sequence from={pipFromFrame} durationInFrames={pipDurationInFrames} name="PiP">
          <div
            style={{
              position: "absolute",
              left: 640,
              top: 220,
              width: 320,
              height: 240,
              overflow: "hidden",
              borderRadius: 10,
              boxShadow: `0 0 0 3px ${accent}, 0 12px 28px rgba(0,0,0,0.45)`
            }}
          >
            <OffthreadVideo
              src={pip}
              muted
              startFrom={Math.max(0, Math.round(pipStartSeconds * 30))}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </div>
        </Sequence>
      ) : null}

      {graphicsDir && graphicsFrameCount > 0 ? (
        <Sequence
          from={graphicsFromFrame}
          durationInFrames={graphicsFrameCount}
          name="HyperFrames"
        >
          <GraphicsOverlay dir={graphicsDir} count={graphicsFrameCount} />
        </Sequence>
      ) : null}

      <Captions
        captions={captions || []}
        accent={accent}
        text={palette?.text || "#FFFFFF"}
      />

      {(sfx || []).map((item, i) =>
        item?.src ? (
          <Sequence key={`sfx-${i}`} from={Math.max(0, item.fromFrame)} name={`SFX-${i}`}>
            <Html5Audio
              src={mediaSrc(item.src)}
              volume={Math.max(0.04, Math.min(0.22, item.volume ?? 0.12))}
            />
          </Sequence>
        ) : null
      )}
    </AbsoluteFill>
  );
};
