import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { OPERATOR_NAME, SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" updated="23 December 2026">
      <p>
        People tell Bridge difficult, personal things. This page says plainly what is stored, who can see it, and how to
        delete it. Bridge is run by {OPERATOR_NAME}. Questions:{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>

      <h2>What the other person sees</h2>
      <ul>
        <li>Your display name, and the messages you choose to send in the shared conversation.</li>
        <li>Questions and summaries Bridge writes for everyone, which are based only on the shared conversation.</li>
        <li>
          They are not shown your private chat, your original drafts, your ratings or your email address. When the AI writes
          something for them, it is not given your private chat either. It may privately remind you of something you told
          it, and only you see that. Still, no system is perfect: if something would put you in danger if it came out,
          please don&apos;t write it here.
        </li>
      </ul>

      <h2>What we store</h2>
      <ul>
        <li>The room: names, private chats, drafts you send, shared messages, Bridge&apos;s questions and summaries.</li>
        <li>Your email address, only if you sign in, and which rooms are yours.</li>
        <li>Feedback you give, and whether Bridge&apos;s suggested wording was used, changed or dropped.</li>
        <li>
          If something you write suggests you may be unsafe, a private marker so that we can show you support options. Only
          you see them.
        </li>
        <li>Your IP address, briefly, to stop abuse. Our hosting provider also keeps ordinary server logs.</li>
      </ul>
      <p>
        Rooms can contain sensitive information, such as details about your health, relationships or beliefs. You decide
        what to write, and by writing it you ask us to process it to run the conversation.
      </p>

      <h2>Who processes it for us</h2>
      <ul>
        <li>
          <strong>OpenAI</strong> receives what you write, and voice recordings if you dictate, to generate Bridge&apos;s
          replies. Bridge itself does not keep the recordings. OpenAI handles this data under its own API terms and may
          keep it for a limited time to detect misuse.
        </li>
        <li><strong>Our hosting provider</strong> runs the website and stores the database.</li>
        <li><strong>Resend</strong> delivers sign-in links and reminders. Reminders contain the room name, never what anyone wrote.</li>
      </ul>
      <p>
        These companies may process data outside your country, including in the United States. We don&apos;t sell your data
        or show ads.
      </p>

      <h2>How Bridge learns</h2>
      <p>
        To improve its wording, Bridge looks at its own suggested rewrites, the version that was finally shared, ratings
        and comments. It turns them into general writing guidelines. Your private chat is not used for this.
      </p>

      <h2>Cookies</h2>
      <p>
        One cookie keeps you signed in and one remembers your language. Your browser also stores a key for each room you
        joined. There are no advertising or tracking cookies.
      </p>

      <h2>Keeping and deleting</h2>
      <ul>
        <li>We keep rooms until they are deleted, so you can come back to them.</li>
        <li>
          Signed in, you can delete your account under My rooms. This removes your email address, private chats and drafts.
          Messages you already shared stay with the other person, and the room is removed once nobody is left in it.
        </li>
        <li>
          Without an account, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with the room&apos;s invite
          code. We may ask a question to check that you were part of it.
        </li>
        <li>Deleted data can remain in backups for a short time before it is overwritten.</li>
      </ul>
      <p>
        Depending on where you live, you may also have the right to a copy of your data, to correct it, to object to its
        use, or to complain to your data protection authority. Write to us and we will help.
      </p>

      <h2>Security</h2>
      <p>
        Connections are encrypted, room keys and sign-in links are stored only in scrambled form, and access is limited.
        No service is perfectly secure. Anyone who can use your phone, browser or email may be able to open your rooms.
      </p>

      <h2>Age</h2>
      <p>Bridge is for adults. Please don&apos;t use it if you are under 18.</p>

      <h2>Changes</h2>
      <p>If this page changes in a way that matters, we will say so on the site and update the date above.</p>
    </LegalPage>
  );
}
