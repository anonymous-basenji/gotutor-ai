import type { MetaFunction } from 'react-router';
import SignIn from '../components/SignIn/SignIn';

export const meta: MetaFunction = () => [
  { title: "Sign In — GoTutor.ai" },
  { name: "description", content: "Finish signing in to GoTutor.ai." },
];

export default function SignInRoute() {
  return <SignIn />;
}
