import React from "react";
import { Composition } from "remotion";
import { HikayaTemplate } from "./HikayaTemplate";
import {
  episodeProps,
  FPS,
  TOTAL_DURATION_IN_FRAMES,
} from "./episodeProps";

export const RemotionRoot: React.FC = () => {
  const durationInFrames =
    typeof TOTAL_DURATION_IN_FRAMES === "number" && TOTAL_DURATION_IN_FRAMES > 0
      ? TOTAL_DURATION_IN_FRAMES
      : 1150;

  return (
    <Composition
      id="HikayaAlImanStory"
      component={HikayaTemplate}
      durationInFrames={durationInFrames}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={episodeProps}
    />
  );
};

export default RemotionRoot;
