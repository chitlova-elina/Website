import React from "react";
import { Composition } from "remotion";
import { TalkingHeadReel, defaultTalkingHeadProps, type TalkingHeadProps } from "./TalkingHeadReel";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="TalkingHeadReel"
      component={TalkingHeadReel}
      durationInFrames={defaultTalkingHeadProps.durationInFrames}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={defaultTalkingHeadProps}
      calculateMetadata={async ({ props }) => {
        const p = props as TalkingHeadProps;
        return {
          durationInFrames: Math.max(30, Number(p.durationInFrames) || 300),
          props
        };
      }}
    />
  );
};
