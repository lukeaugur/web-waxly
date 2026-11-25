import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PreGradeHintBanner } from "../PreGradeHintBanner";

describe("PreGradeHintBanner", () => {
  it("renders centering, corners, edges, surface, estimated grade, and summary", () => {
    render(
      <PreGradeHintBanner
        preGrade={{
          centering: "55/45",
          corners: "Sharp",
          edges: "Clean",
          surface: "Glossy",
          estimatedGrade: "PSA 9",
          summary: "Slight off-center left to right",
        }}
      />
    );

    expect(screen.getByText("AI Pre-Grade Condition Hint")).toBeInTheDocument();
    expect(screen.getByText("Est. PSA 9")).toBeInTheDocument();
    expect(screen.getByText(/55\/45/)).toBeInTheDocument();
    expect(screen.getByText("Slight off-center left to right")).toBeInTheDocument();
  });
});
