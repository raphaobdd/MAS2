type Finding = { title: string; severity: string; status: string };

export async function generateReportContent(
  name: string,
  findings: Finding[],
  useAi = false,
) {
  if (useAi)
    throw new Error(
      "Legacy report AI path is disabled; use the authorized agent engine",
    );
  const source = findings
    .map(
      (item, index) =>
        `${index + 1}. ${item.severity}: ${item.title} (${item.status})`,
    )
    .join("\n");
  return {
    content: `# ${name}\n\n${findings.length} recorded findings.\n\n${source || "No findings recorded."}`,
    stages: "deterministic",
  };
}
