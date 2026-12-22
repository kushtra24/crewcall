// One person, fresh from the database (the profile waits here for the Telegram link to complete).
export default defineEventHandler(async event =>
  toStudent(one(await db(`students?id=eq.${encodeURIComponent(getRouterParam(event, 'id')!)}&select=${STUDENT_SELECT}`))))
