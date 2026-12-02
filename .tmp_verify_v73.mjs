import { runPhase1 } from "./.tmp_verify_v73_phase1.mjs";
import { runPhase2 } from "./.tmp_verify_v73_phase2.mjs";
import { runPhase3 } from "./.tmp_verify_v73_phase3.mjs";

const phaseArg = process.argv.find((a) => a.startsWith("--phase="))?.split("=")[1] ?? "";

async function main() {
  if (phaseArg === "1") {
    const rep = await runPhase1();
    process.exit(rep.overallStatus === "PASS" ? 0 : 1);
  }
  if (phaseArg === "2") {
    const rep = await runPhase2();
    process.exit(rep.overallStatus === "PASS" ? 0 : 1);
  }
  if (phaseArg === "3") {
    const rep = await runPhase3();
    process.exit(rep.overallStatus === "PASS" ? 0 : 1);
  }
  if (phaseArg === "all") {
    const r1 = await runPhase1();
    const r2 = await runPhase2();
    const r3 = await runPhase3();
    const ok = r1.overallStatus === "PASS" && r2.overallStatus === "PASS" && r3.overallStatus === "PASS";
    process.exit(ok ? 0 : 1);
  }

  console.error("Usage: node .tmp_verify_v73.mjs --phase=1|2|3|all");
  process.exit(2);
}

main().catch((err) => {
  console.error("Verification runner failed:", err);
  process.exit(1);
});
