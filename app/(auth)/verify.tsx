/**
 * The 6-digit code step now lives inside <AuthForm /> (so it can also run
 * inside the sign-in popup, which has nowhere to navigate to). This route is
 * kept alive because links to `/(auth)/verify?email=` may still be out there:
 * sign-in reads the same `?email=` param and opens straight at the code step.
 */
export { default } from "./sign-in";
