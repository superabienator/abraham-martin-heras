"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  BloomEffect,
  BrightnessContrastEffect,
  EffectComposer,
  EffectPass,
  HueSaturationEffect,
  Pass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from "postprocessing";

class StatsCapturePass extends Pass {
  private onStats: (calls: number, triangles: number) => void;

  constructor(onStats: (calls: number, triangles: number) => void) {
    super("StatsCapturePass");
    this.needsSwap = false;
    this.onStats = onStats;
  }

  render(renderer: THREE.WebGLRenderer) {
    this.onStats(renderer.info.render.calls, renderer.info.render.triangles);
  }
}

export function PostProcessingRig({
  nightFactor,
  onSceneRenderStats,
}: {
  nightFactor: number;
  onSceneRenderStats?: (calls: number, triangles: number) => void;
}) {
  const { gl, scene, camera, size } = useThree();
  const composerRef = useRef<EffectComposer | null>(null);
  const bloomRef = useRef<BloomEffect | null>(null);
  const onStatsRef = useRef(onSceneRenderStats);

  useEffect(() => {
    onStatsRef.current = onSceneRenderStats;
  }, [onSceneRenderStats]);

  useEffect(() => {
    const comp = new EffectComposer(gl, {
      multisampling: 0,
      frameBufferType: THREE.HalfFloatType,
    });
    const renderPass = new RenderPass(scene, camera);
    const statsPass = new StatsCapturePass((calls, triangles) => {
      onStatsRef.current?.(calls, triangles);
    });

    const bloomEffect = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 0.92,
      luminanceSmoothing: 0.25,
      intensity: 0.28,
    });

    const bcEffect = new BrightnessContrastEffect({
      brightness: 0.01,
      contrast: 0.07,
    });

    const hsEffect = new HueSaturationEffect({
      hue: 0,
      saturation: 0.09,
    });

    const vignetteEffect = new VignetteEffect({
      eskil: false,
      offset: 0.35,
      darkness: 0.26,
    });

    const toneMappingEffect = new ToneMappingEffect({
      mode: ToneMappingMode.AGX,
    });

    const effectPass = new EffectPass(
      camera,
      bloomEffect,
      bcEffect,
      hsEffect,
      vignetteEffect,
      toneMappingEffect
    );

    comp.addPass(renderPass);
    comp.addPass(statsPass);
    comp.addPass(effectPass);
    comp.setSize(size.width, size.height);

    composerRef.current = comp;
    bloomRef.current = bloomEffect;

    return () => {
      composerRef.current = null;
      bloomRef.current = null;
      comp.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera]);

  useEffect(() => {
    composerRef.current?.setSize(size.width, size.height);
  }, [size.width, size.height]);

  useFrame((_, delta) => {
    if (bloomRef.current) {
      bloomRef.current.intensity = 0.28 + nightFactor * 0.28;
    }
    composerRef.current?.render(Math.min(delta, 0.05));
  }, 1);

  return null;
}
