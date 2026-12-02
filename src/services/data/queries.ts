/** Leituras: tudo que o usuário logado pode ver (o RLS filtra no servidor). */
import type { AppNotification, CollectionPoint, Delivery, Donation, Enrollment, EnrollmentSubmission, PendingReviews, Profile, StockItem, StockMovement, SupportRequest, SupportTicket, UserSettings } from "../../domain/models";
import { findActiveEnrollment } from "../../domain/models";
import type { MyInterest, OpenNeed } from "../../domain/needs";
import { PICKUP_CODE_MAX_ATTEMPTS } from "../../domain/rules";
import { requireSupabase } from "../../lib/supabase";
import { signedUrl } from "../storageService";
import type { ProfileRow, EnrollmentRow, CollectionPointRow, StockItemRow, DonationRow, RequestRow, DeliveryRow, StockMovementRow, NotificationRow, SettingsRow, TicketRow, PickupCodeRow, PendingEnrollmentRow, PendingAccountRow, OpenNeedRow, MyInterestRow } from "./rows";
import { PROFILE_COLUMNS, ENROLLMENT_COLUMNS, POINT_COLUMNS, STOCK_COLUMNS, DONATION_COLUMNS, REQUEST_COLUMNS, DELIVERY_COLUMNS, MOVEMENT_COLUMNS, NOTIFICATION_COLUMNS, TICKET_COLUMNS, SETTINGS_COLUMNS } from "./columns";
import { toProfile, toEnrollment, toPoint, toStock, toDonation, toRequest, toMovement, toNotification, toSettings, toTicket } from "./mappers";
import { unwrap } from "./client";

export interface RemoteSnapshot {
  profile: Profile;
  enrollment: Enrollment | null;
  enrollmentHistory: EnrollmentSubmission[];
  points: CollectionPoint[];
  stock: StockItem[];
  donations: Donation[];
  requests: SupportRequest[];
  deliveries: Delivery[];
  movements: StockMovement[];
  notifications: AppNotification[];
  tickets: SupportTicket[];
  settings: UserSettings | null;
  pickupCodes: Record<string, string>;
  /** Pedidos cujo código foi bloqueado após 5 tentativas erradas. */
  lockedPickupCodes: string[];
}

/**
 * A equipe vê os registros de todos: carrega tudo que ainda exige
 * ação e só o histórico recente do que já terminou. Estudantes e doadores já
 * recebem só os próprios registros pelo RLS, e as regras de elegibilidade do
 * estudante precisam do histórico completo dele.
 */
export const TEAM_HISTORY_LIMIT = 100;

const byNewest = <T extends { created_at: string }>(rows: T[]) =>
  rows.sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));

async function loadTeamRequests() {
  const db = requireSupabase();
  const [open, closed] = await Promise.all([
    unwrap<RequestRow[]>(db.from("requests").select(REQUEST_COLUMNS).not("status", "in", "(delivered,cancelled)")),
    unwrap<RequestRow[]>(
      db
        .from("requests")
        .select(REQUEST_COLUMNS)
        .in("status", ["delivered", "cancelled"])
        .order("created_at", { ascending: false })
        .limit(TEAM_HISTORY_LIMIT),
    ),
  ]);
  return byNewest([...open, ...closed]);
}

async function loadTeamDonations() {
  const db = requireSupabase();
  const [pending, done] = await Promise.all([
    unwrap<DonationRow[]>(db.from("donations").select(DONATION_COLUMNS).in("status", ["scheduled", "received", "approved"])),
    unwrap<DonationRow[]>(
      db
        .from("donations")
        .select(DONATION_COLUMNS)
        .in("status", ["rejected", "stocked"])
        .order("created_at", { ascending: false })
        .limit(TEAM_HISTORY_LIMIT),
    ),
  ]);
  return byNewest([...pending, ...done]);
}

/** Teto de atendimentos abertos carregados para a equipe (os mais antigos primeiro). */
export const TEAM_OPEN_TICKETS_LIMIT = 200;

/**
 * Atendimentos para a equipe: os abertos (quem espera há mais tempo primeiro),
 * os respondidos/encerrados mais recentes e os do próprio coletor.
 */
async function loadTeamTickets(userId: string) {
  const db = requireSupabase();
  const [open, done, own] = await Promise.all([
    unwrap<TicketRow[]>(
      db.from("support_tickets").select(TICKET_COLUMNS).eq("status", "open").order("created_at", { ascending: true }).limit(TEAM_OPEN_TICKETS_LIMIT),
    ),
    unwrap<TicketRow[]>(
      db.from("support_tickets").select(TICKET_COLUMNS).neq("status", "open").order("created_at", { ascending: false }).limit(TEAM_HISTORY_LIMIT),
    ),
    unwrap<TicketRow[]>(
      db.from("support_tickets").select(TICKET_COLUMNS).eq("user_id", userId).order("created_at", { ascending: false }).limit(TEAM_HISTORY_LIMIT),
    ),
  ]);
  const unique = new Map([...open, ...done, ...own].map((row) => [row.id, row]));
  return byNewest([...unique.values()]);
}

/** Carrega tudo que o usuário logado pode ver (o RLS filtra no servidor). */
export async function loadSnapshot(userId: string): Promise<RemoteSnapshot> {
  const db = requireSupabase();
  const profileRow = await unwrap<ProfileRow>(
    db.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).single(),
  );
  if (!profileRow.role) throw new Error("BUSINESS_RULE: Conclua o cadastro escolhendo um perfil.");
  const profile = toProfile({ ...profileRow, role: profileRow.role });
  if (profileRow.avatar_path) {
    profile.avatarUri = await signedUrl("avatars", profileRow.avatar_path).catch(() => undefined);
  }
  // Painel e mapa de impacto: o admin consulta os mesmos dados da equipe (o RLS libera só leitura).
  const isTeam = profile.role === "collector" || profile.role === "admin";

  const [enrollmentRows, points, stock, donations, requests, deliveries, movements, notifications, tickets, settings, codes] =
    await Promise.all([
      unwrap<EnrollmentRow[]>(
        db.from("enrollments").select(ENROLLMENT_COLUMNS).eq("student_id", userId).order("created_at", { ascending: false }),
      ),
      unwrap<CollectionPointRow[]>(
        db.from("collection_points").select(POINT_COLUMNS).order("distance_km"),
      ),
      unwrap<StockItemRow[]>(db.from("stock_items").select(STOCK_COLUMNS).order("category")),
      isTeam ? loadTeamDonations() : unwrap<DonationRow[]>(
        db.from("donations").select(DONATION_COLUMNS).order("created_at", { ascending: false }),
      ),
      isTeam ? loadTeamRequests() : unwrap<RequestRow[]>(
        db.from("requests").select(REQUEST_COLUMNS).order("created_at", { ascending: false }),
      ),
      unwrap<DeliveryRow[]>(
        isTeam
          ? db.from("deliveries").select(DELIVERY_COLUMNS).order("delivered_at", { ascending: false }).limit(TEAM_HISTORY_LIMIT)
          : db.from("deliveries").select(DELIVERY_COLUMNS),
      ),
      isTeam
        ? unwrap<StockMovementRow[]>(
            db.from("stock_movements").select(MOVEMENT_COLUMNS).order("created_at", { ascending: false }).limit(50),
          )
        : Promise.resolve([] as StockMovementRow[]),
      unwrap<NotificationRow[]>(
        db.from("notifications").select(NOTIFICATION_COLUMNS).order("created_at", { ascending: false }).limit(50),
      ),
      profile.role === "admin" ? loadTeamTickets(userId) : unwrap<TicketRow[]>(
        db.from("support_tickets").select(TICKET_COLUMNS).order("created_at", { ascending: false }),
      ),
      unwrap<SettingsRow | null>(
        db.from("user_settings").select(SETTINGS_COLUMNS).eq("user_id", userId).maybeSingle(),
      ),
      profile.role === "student"
        ? unwrap<PickupCodeRow[]>(db.from("pickup_codes").select("request_id, code, failed_attempts"))
        : Promise.resolve([] as PickupCodeRow[]),
    ]);

  const enrollmentHistory = enrollmentRows.map(toEnrollment);
  const enrollment = findActiveEnrollment(enrollmentHistory);

  return {
    profile,
    enrollment,
    enrollmentHistory,
    points: points.map(toPoint),
    stock: stock.map(toStock),
    donations: donations.map(toDonation),
    requests: requests.map(toRequest),
    deliveries: deliveries.map((d) => ({
      requestId: d.request_id,
      receiptNumber: d.receipt_number,
      photoUri: d.photo_path,
      signaturePath: d.signature_path,
      deliveredAt: d.delivered_at,
      collectorName: d.collector_name,
    })),
    movements: movements.map(toMovement),
    notifications: notifications.map(toNotification),
    tickets: tickets.map(toTicket),
    settings: settings ? toSettings(settings) : null,
    pickupCodes: Object.fromEntries(codes.map((c) => [c.request_id, c.code])),
    lockedPickupCodes: codes.filter((c) => c.failed_attempts >= PICKUP_CODE_MAX_ATTEMPTS).map((c) => c.request_id),
  };
}


/** Pendências de validação. As RPCs recusam quem não é admin ativo. */
export async function loadPendingReviews(): Promise<PendingReviews> {
  const db = requireSupabase();
  const [enrollments, accounts] = await Promise.all([
    unwrap<PendingEnrollmentRow[]>(db.rpc("list_pending_enrollments")),
    unwrap<PendingAccountRow[]>(db.rpc("list_pending_accounts")),
  ]);
  return {
    enrollments: (enrollments ?? []).map((r) => ({
      enrollmentId: r.enrollment_id,
      studentName: r.student_name,
      schoolName: r.school_name,
      enrollmentNumber: r.enrollment_number,
      grade: r.grade,
      validUntil: r.valid_until,
      submittedAt: r.submitted_at,
      documentPath: r.document_path,
      cadUnicoPath: r.cadunico_document_path,
      files: r.student_files ?? [],
    })),
    accounts: (accounts ?? []).map((r) => ({
      profileId: r.profile_id,
      role: r.role,
      fullName: r.full_name,
      email: r.email,
      phone: r.phone ?? undefined,
      donorKind: r.donor_kind ?? undefined,
      reviewNote: r.review_note ?? undefined,
      createdAt: r.created_at,
      files: r.files ?? [],
    })),
  };
}

/** Necessidades abertas (anônimas) e interesses do doador. As RPCs recusam quem não é doador ativo. */
export async function loadNeeds(): Promise<{ needs: OpenNeed[]; interests: MyInterest[] }> {
  const db = requireSupabase();
  const [needs, interests] = await Promise.all([
    unwrap<OpenNeedRow[]>(db.rpc("list_open_needs")),
    unwrap<MyInterestRow[]>(db.rpc("list_my_interests")),
  ]);
  return {
    needs: (needs ?? []).map((r) => ({
      id: r.need_id,
      category: r.category,
      size: r.size,
      quantity: r.quantity,
      district: r.district,
      createdAt: r.created_at,
      interestedCount: r.interested_count,
      mine: r.mine,
    })),
    interests: (interests ?? []).map((r) => ({
      id: r.interest_id,
      needId: r.need_id,
      category: r.category,
      size: r.size,
      quantity: r.quantity,
      district: r.district,
      status: r.status,
      createdAt: r.created_at,
    })),
  };
}
