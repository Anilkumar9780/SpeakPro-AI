import * as Notifications from "expo-notifications";

export interface ReminderConfig {
  enabled: boolean;
  hour: number;
  minute: number;
  practiceMinutes: number;
  quietStartHour: number;
  quietEndHour: number;
}

export async function scheduleDailyReminders(config: ReminderConfig): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") {
    return false;
  }

  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!config.enabled) return true;

  // Respect quiet hours
  if (config.hour >= config.quietStartHour || config.hour < config.quietEndHour) {
    return true;
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Time for your English practice!",
      body: `Your ${config.practiceMinutes}-minute FlexSpeak AI speaking session is ready.`,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: config.hour,
      minute: config.minute,
    },
  });

  return true;
}
