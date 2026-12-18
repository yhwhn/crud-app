import { pool } from './db.js';

const employees = [
  ['Susan', 'Jordon', 'susan@example.com', 95000, '2019-04-11'],
  ['Adrienne', 'Doak', 'adrienne@example.com', 80000, '2019-04-17'],
  ['Rolf', 'Hegdal', 'rolf@example.com', 79000, '2019-05-01'],
  ['Kent', 'Rosner', 'kent@example.com', 56000, '2019-05-03'],
  ['Arsenio', 'Grant', 'arsenio@example.com', 65000, '2019-06-13'],
  ['Laurena', 'Lurie', 'laurena@example.com', 120000, '2019-07-30'],
  ['George', 'Tallman', 'george@example.com', 90000, '2019-08-15'],
  ['Jesica', 'Watlington', 'jesica@example.com', 60000, '2019-10-10'],
  ['Matthew', 'Warren', 'matthew@example.com', 71000, '2019-10-15'],
  ['Lyndsey', 'Follette', 'lyndsey@example.com', 110000, '2020-01-15'],
];

const client = await pool.connect();
try {
  await client.query('BEGIN');
  const { rows } = await client.query('SELECT count(*)::int AS count FROM employees');
  if (rows[0].count === 0) {
    for (const values of employees) {
      await client.query('INSERT INTO employees (first_name, last_name, email, salary, hire_date) VALUES ($1, $2, $3, $4, $5)', values);
    }
    process.stdout.write(`Imported ${employees.length} employees\n`);
  } else {
    process.stdout.write('Employees table already contains data\n');
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
