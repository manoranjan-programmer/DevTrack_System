import '../src/config/env.js';
import { connectToDatabase, disconnectFromDatabase } from '../src/db/connect.js';
import { Issue } from '../src/models/Issue.js';

/**
 * Idempotent migration for upgrading existing 2-role DevTrack data to the 3-role model:
 * - Copies legacy assignedTo into assignedDeveloper when assignedDeveloper is unset.
 * - Flags legacy 'Resolved' issues with legacyResolution: true without fabricating tester verification.
 */
async function runMigration() {
  await connectToDatabase();

  const devResult = await Issue.updateMany(
    {
      assignedTo: { $ne: null },
      assignedDeveloper: null,
    },
    [
      {
        $set: {
          assignedDeveloper: '$assignedTo',
        },
      },
    ],
  );

  const legacyResult = await Issue.updateMany(
    {
      status: 'Resolved',
      legacyResolution: { $ne: true },
    },
    {
      $set: { legacyResolution: true },
    },
  );

  console.log(
    `Migration complete: ${devResult.modifiedCount} issues updated with assignedDeveloper; ${legacyResult.modifiedCount} legacy Resolved issues tagged.`,
  );
}

runMigration()
  .catch((error) => {
    console.error('Migration failed', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectFromDatabase();
  });
