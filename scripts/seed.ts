import 'dotenv/config';
import { pool } from '../src/db/index.ts';
import { seedDemoData } from '../src/db/seed-data.ts';

async function main() {
  try {
    console.log('Seeding PeerBridge demo data into Cloud SQL (PostgreSQL)...');
    const summary = await seedDemoData();
    console.log(
      `Seed complete (${summary.totalDemoTutors} total demo tutors configured): ` +
        `added ${summary.addedTutors} tutors, ${summary.addedLearners} learners, ` +
        `${summary.addedSkills} skills, ${summary.addedFutureSlots} future UTC slots, ${summary.addedReviews} demo reviews.`
    );
  } catch (error) {
    console.error('Failed to seed demo data:', error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
