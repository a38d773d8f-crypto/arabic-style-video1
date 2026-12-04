import React from "react";
import { Composition } from "remotion";
import { HikayaTemplate } from "./HikayaTemplate";
import { FPS, HikayaProps, TOTAL_FRAMES } from "./episodeProps";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="HikayaAlImanStory"
      component={HikayaTemplate}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={HikayaProps}
    />
  );
};
