import type { MetaFunction } from "react-router";
import Home from "../components/Home/Home";

export const meta: MetaFunction = () => [
  { title: "GoTutor.ai — An AI homework helper" },
  { name: "description", content: "GoTutor.ai guides students through their homework with questions, not answers, and lets parents and teachers read every conversation." },
];

export default function HomeRoute() {
  return <Home />;
}
