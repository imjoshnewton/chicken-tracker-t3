/** Sign-in and sign-up keep the top padding the root layout used to give every page. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="pt-15 lg:pt-16">{children}</div>;
}
