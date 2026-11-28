import React from "react";
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { AqiGauge } from "@/components/AqiGauge";
import { AuthModal } from "@/components/AuthModal";

describe("AqiGauge", () => {
  it("renders AQI reading, category, PM2.5 and PM10", () => {
    render(<AqiGauge aqi={112} category="Sensitive" pm25={41.5} pm10={78.2} />);
    expect(screen.getByText("112")).toBeInTheDocument();
    expect(screen.getByText("Sensitive")).toBeInTheDocument();
    expect(screen.getByText("41.5 µg/m³")).toBeInTheDocument();
    expect(screen.getByText("78.2 µg/m³")).toBeInTheDocument();
  });

  it("handles unavailable data gracefully", () => {
    render(<AqiGauge aqi={null} category="Unavailable" pm25={null} pm10={null} />);
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
  });
});

describe("AuthModal", () => {
  it("toggles to registration and exposes age-group safety selector", () => {
    render(
      <AuthModal open={true} onClose={() => {}} onAuthenticated={() => {}} />
    );
    fireEvent.click(screen.getByText("Create an account"));
    expect(
      screen.getByLabelText("Age Group (Community Safety Policy)")
    ).toBeInTheDocument();
  });
});
