"use client";

import { useEffect, useState } from "react";
import { getCatalog, loadLesson } from "../lesson/load";

const eye: [number, number, number, number] = [.4, .43, .075, .08];

export default function HeroStill() {
  const [poster, setPoster] = useState("/lessons/portrait/2d44b8283210/poster.webp");

  useEffect(() => {
    let current = true;
    getCatalog().then(items => {
      const portrait = items.find(item => item.id === "portrait");
      if (!portrait) return;
      return loadLesson(portrait.manifest).then(lesson => {
        if (current) setPoster(lesson.media.poster);
      });
    }).catch(() => {});
    return () => { current = false; };
  }, []);

  return (
    <a className="hero-still" href="#try">
      <figure>
        <div className="hero-still-frame">
          <img src={poster} alt="Finished portrait with the eye selected" width="1280" height="720" />
          <span
            className="hero-crop"
            style={{ left: `${eye[0] * 100}%`, top: `${eye[1] * 100}%`, width: `${eye[2] * 100}%`, height: `${eye[3] * 100}%` }}
            aria-hidden="true"
          />
        </div>
        <figcaption>
          <strong>Select the eye.</strong>
          <span>Replay the 4.8 seconds that made it.</span>
        </figcaption>
      </figure>
    </a>
  );
}
