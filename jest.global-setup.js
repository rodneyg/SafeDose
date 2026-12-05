// Pin the timezone for every Jest worker. globalSetup runs before workers
// start, so the DST regression tests behave the same on UTC CI runners.
module.exports = async () => {
  process.env.TZ = 'America/Detroit';
};
