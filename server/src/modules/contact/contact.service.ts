import { prisma } from '../../lib/prisma';
import { sendMail } from '../../lib/mailer';
import { notifyStaff } from '../../lib/notifications';
import { getHotelOrThrow } from '../rooms/rooms.service';
import type { ContactInput } from './contact.schemas';

export async function submitContactMessage(input: ContactInput) {
  const saved = await prisma.contactMessage.create({
    data: {
      name: input.name,
      email: input.email,
      phone: input.phone || null,
      subject: input.subject,
      message: input.message,
    },
  });

  await notifyStaff({
    type: 'CONTACT_MESSAGE',
    title: 'New contact message',
    message: `${input.name} <${input.email}> — ${input.subject}`,
  });

  try {
    const hotel = await getHotelOrThrow();
    await sendMail({
      to: hotel.email,
      subject: `[Website enquiry] ${input.subject}`,
      text: `From: ${input.name} <${input.email}>${input.phone ? ` / ${input.phone}` : ''}\n\n${input.message}`,
    });
  } catch (error) {
    console.error('[contact] failed to email hotel', error);
  }

  return { id: saved.id, message: 'Thank you for reaching out. Our guest relations team will respond shortly.' };
}
