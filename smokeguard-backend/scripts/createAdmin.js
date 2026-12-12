import dotenv from 'dotenv';
import pool from '../src/config/db.js';
import { initDatabase } from '../src/config/initDb.js';
import { UserService } from '../src/services/UserService.js';
import { UserValidator } from '../src/validators/UserValidator.js';
import { toHttpError } from '../src/middlewares/errorHandler.js';

dotenv.config();

const USAGE = 'Usage: npm run create-admin -- <username> <email> "<Full name>" <password>';

const main = async () => {
  const [username, email, fullName, password] = process.argv.slice(2);
  const { error, value } = UserValidator.createAdminSchema.validate(
    { username, email, fullName, password },
    { abortEarly: false }
  );
  if (error) {
    console.error(error.details.map((d) => d.message).join('; '));
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  await initDatabase();
  const admin = await new UserService().createAdmin(value);
  console.log(`Admin "${admin.username}" created`);
};

main()
  .catch((err) => {
    console.error(toHttpError(err).message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
