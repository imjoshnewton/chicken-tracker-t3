export const metadata = {
  // A plain string title would end the " | FlockNerd" template for Edit, Summary and Breeding below.
  title: { default: "Flock", template: "%s | FlockNerd" },
  description: "Flock Stats for Nerds",
};

export default async function FlockLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
