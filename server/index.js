import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import cors from 'cors';
import express from 'express';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '.env') });

const PORT = Number(process.env.PORT || 5174);
const SUPABASE_URL = process.env.SUPABASE_URL?.trim();
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

function isServerConfigured() {
  return Boolean(
    SUPABASE_URL &&
      SUPABASE_SERVICE_ROLE_KEY &&
      !SUPABASE_URL.includes('your-project-id') &&
      !SUPABASE_SERVICE_ROLE_KEY.includes('your-supabase-service-role-key'),
  );
}

const supabaseAdmin = isServerConfigured()
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : null;

const app = express();
app.use(cors());
app.use(express.json());

const VALID_ROLES = new Set(['ADMIN', 'SHIFT_LEADER', 'EMPLOYEE']);
const VALID_STATUSES = new Set(['active', 'on_leave', 'resigned']);

async function writeAdminAuditLog({ actorId, action, targetTable, targetId, summary, metadata = {} }) {
  if (!supabaseAdmin) return;
  await supabaseAdmin.from('admin_audit_logs').insert({
    actor_id: actorId ?? null,
    action,
    target_table: targetTable,
    target_id: targetId ?? null,
    summary,
    metadata,
  });
}

function ensureConfigured(res) {
  if (!supabaseAdmin) {
    res.status(503).json({
      error:
        'Backend quản trị chưa cấu hình SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trong attendance-app/server/.env.',
    });
    return false;
  }
  return true;
}

async function requireAdmin(req, res, next) {
  if (!ensureConfigured(res)) return;

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Thiếu token xác thực Quản trị viên.' });
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    }

    const { data: actor, error: profileError } = await supabaseAdmin
      .from('employees')
      .select('id, full_name, employee_code, account_role, is_locked, status')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (profileError || !actor) {
      return res.status(403).json({ error: 'Không tìm thấy hồ sơ nhân viên của bạn.' });
    }

    if (actor.is_locked || actor.status === 'resigned') {
      return res.status(403).json({ error: 'Tài khoản quản trị của bạn đang bị khóa hoặc ngừng hoạt động.' });
    }

    if (actor.account_role !== 'ADMIN') {
      return res.status(403).json({ error: 'Chỉ ADMIN mới có quyền thực hiện thao tác này.' });
    }

    req.adminActor = actor;
    return next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    return res.status(500).json({ error: 'Lỗi máy chủ khi kiểm tra quyền ADMIN.' });
  }
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    configured: isServerConfigured(),
  });
});

// Hỗ trợ đăng nhập bằng tên đăng nhập hoặc mã nhân viên mà không làm lộ danh sách nhân viên
app.post('/api/auth/resolve-identifier', async (req, res) => {
  if (!ensureConfigured(res)) return;

  const raw = String(req.body?.identifier || '').trim();
  if (!raw) {
    return res.status(400).json({ error: 'Vui lòng nhập email, tên đăng nhập hoặc mã nhân viên.' });
  }

  if (raw.includes('@')) {
    return res.json({ email: raw.toLowerCase() });
  }

  if (!/^[a-zA-Z0-9._-]+$/.test(raw)) {
    return res.status(400).json({ error: 'Tên đăng nhập hoặc mã nhân viên không hợp lệ.' });
  }

  try {
    let { data, error } = await supabaseAdmin
      .from('employees')
      .select('email, is_locked, status')
      .ilike('employee_code', raw)
      .limit(1)
      .maybeSingle();

    if (!error && !data) {
      const byUsername = await supabaseAdmin
        .from('employees')
        .select('email, is_locked, status')
        .ilike('username', raw)
        .limit(1)
        .maybeSingle();
      data = byUsername.data;
      error = byUsername.error;
    }

    if (error) {
      return res.status(500).json({ error: 'Không thể tra cứu tài khoản đăng nhập.' });
    }

    if (!data || !data.email) {
      return res.status(404).json({ error: 'Không tìm thấy tài khoản phù hợp.' });
    }

    if (data.is_locked || data.status === 'resigned') {
      return res.status(403).json({ error: 'Tài khoản này đang bị khóa hoặc đã nghỉ việc.' });
    }

    return res.json({ email: data.email });
  } catch (err) {
    console.error('Resolve identifier error:', err);
    return res.status(500).json({ error: 'Lỗi máy chủ khi tra cứu tài khoản.' });
  }
});

// Tạo nhân viên mới + tạo tài khoản Supabase Auth an toàn
app.post('/api/admin/employees', requireAdmin, async (req, res) => {
  const {
    employee_code,
    full_name,
    phone,
    email,
    username,
    password,
    position_id,
    area_id,
    supervisor_id,
    account_role = 'EMPLOYEE',
    start_date,
    status = 'active',
  } = req.body || {};

  const cleanCode = String(employee_code || '').trim().toUpperCase();
  const cleanName = String(full_name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanUsername = username ? String(username).trim() : null;
  const cleanPhone = phone ? String(phone).trim() : null;
  const cleanPassword = String(password || '');

  if (!cleanName) {
    return res.status(400).json({ error: 'Họ và tên nhân viên là bắt buộc.' });
  }
  if (!cleanCode) {
    return res.status(400).json({ error: 'Mã nhân viên là bắt buộc.' });
  }
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Vui lòng nhập email đăng nhập hợp lệ.' });
  }
  if (cleanPassword.length < 6) {
    return res.status(400).json({ error: 'Mật khẩu ban đầu phải có ít nhất 6 ký tự.' });
  }
  if (!VALID_ROLES.has(account_role)) {
    return res.status(400).json({ error: 'Quyền tài khoản không hợp lệ.' });
  }
  if (!VALID_STATUSES.has(status)) {
    return res.status(400).json({ error: 'Trạng thái làm việc không hợp lệ.' });
  }

  try {
    // Kiểm tra trùng mã nhân viên, email hoặc tên đăng nhập
    const { data: dupCode } = await supabaseAdmin
      .from('employees')
      .select('id')
      .eq('employee_code', cleanCode)
      .maybeSingle();

    if (dupCode) {
      return res.status(409).json({ error: `Mã nhân viên "${cleanCode}" đã tồn tại.` });
    }

    const { data: dupEmail } = await supabaseAdmin
      .from('employees')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (dupEmail) {
      return res.status(409).json({ error: `Email "${cleanEmail}" đã được sử dụng cho nhân viên khác.` });
    }

    if (cleanUsername) {
      const { data: dupUser } = await supabaseAdmin
        .from('employees')
        .select('id')
        .ilike('username', cleanUsername)
        .maybeSingle();

      if (dupUser) {
        return res.status(409).json({ error: `Tên đăng nhập "${cleanUsername}" đã tồn tại.` });
      }
    }

    const shouldBan = status === 'resigned';
    const { data: authCreated, error: authCreateError } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password: cleanPassword,
      email_confirm: true,
      ban_duration: shouldBan ? '876000h' : 'none',
      user_metadata: {
        full_name: cleanName,
        employee_code: cleanCode,
      },
    });

    if (authCreateError || !authCreated?.user) {
      return res.status(400).json({
        error: authCreateError?.message || 'Không thể tạo tài khoản đăng nhập trên Supabase Auth.',
      });
    }

    const authUserId = authCreated.user.id;
    const { data: inserted, error: insertError } = await supabaseAdmin
      .from('employees')
      .insert({
        auth_user_id: authUserId,
        employee_code: cleanCode,
        full_name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        username: cleanUsername,
        account_role,
        position_id: position_id || null,
        area_id: area_id || null,
        supervisor_id: supervisor_id || null,
        start_date: start_date || new Date().toISOString().slice(0, 10),
        status,
        is_locked: shouldBan,
        resigned_at: status === 'resigned' ? new Date().toISOString().slice(0, 10) : null,
      })
      .select('*')
      .single();

    if (insertError) {
      await supabaseAdmin.auth.admin.deleteUser(authUserId);
      return res.status(400).json({
        error: insertError.message || 'Không thể lưu hồ sơ nhân viên vào PostgreSQL.',
      });
    }

    await writeAdminAuditLog({
      actorId: req.adminActor.id,
      action: 'CREATE_EMPLOYEE',
      targetTable: 'employees',
      targetId: inserted.id,
      summary: `Tạo nhân viên ${cleanName} (${cleanCode}) với quyền ${account_role}`,
      metadata: {
        employee_code: cleanCode,
        email: cleanEmail,
        account_role,
        status,
      },
    });

    return res.status(201).json({ employee: inserted });
  } catch (err) {
    console.error('Create employee error:', err);
    return res.status(500).json({ error: 'Lỗi máy chủ khi tạo nhân viên.' });
  }
});

// Cấp lại mật khẩu hoặc đổi email đăng nhập theo quy trình bảo mật
app.patch('/api/admin/employees/:id/credentials', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { email, password, username } = req.body || {};

  const cleanEmail = email ? String(email).trim().toLowerCase() : null;
  const cleanUsername = username !== undefined ? (username ? String(username).trim() : null) : undefined;
  const cleanPassword = password ? String(password) : null;

  if (!cleanEmail && !cleanPassword && cleanUsername === undefined) {
    return res.status(400).json({ error: 'Cần nhập ít nhất một thông tin đăng nhập để cập nhật.' });
  }
  if (cleanEmail && !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Email đăng nhập mới không hợp lệ.' });
  }
  if (cleanPassword && cleanPassword.length < 6) {
    return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
  }

  try {
    const { data: employee, error: fetchError } = await supabaseAdmin
      .from('employees')
      .select('id, auth_user_id, employee_code, full_name, email, username')
      .eq('id', id)
      .single();

    if (fetchError || !employee) {
      return res.status(404).json({ error: 'Không tìm thấy nhân viên.' });
    }

    if (cleanEmail && cleanEmail !== employee.email) {
      const { data: dupEmail } = await supabaseAdmin
        .from('employees')
        .select('id')
        .eq('email', cleanEmail)
        .neq('id', id)
        .maybeSingle();

      if (dupEmail) {
        return res.status(409).json({ error: `Email "${cleanEmail}" đã thuộc về nhân viên khác.` });
      }
    }

    if (cleanUsername) {
      const { data: dupUser } = await supabaseAdmin
        .from('employees')
        .select('id')
        .ilike('username', cleanUsername)
        .neq('id', id)
        .maybeSingle();

      if (dupUser) {
        return res.status(409).json({ error: `Tên đăng nhập "${cleanUsername}" đã tồn tại.` });
      }
    }

    let authUserId = employee.auth_user_id;

    if (authUserId) {
      const authPayload = {};
      if (cleanEmail) authPayload.email = cleanEmail;
      if (cleanEmail) authPayload.email_confirm = true;
      if (cleanPassword) authPayload.password = cleanPassword;

      if (Object.keys(authPayload).length > 0) {
        const { error: authUpdateErr } = await supabaseAdmin.auth.admin.updateUserById(
          authUserId,
          authPayload,
        );
        if (authUpdateErr) {
          return res.status(400).json({ error: authUpdateErr.message });
        }
      }
    } else if (cleanEmail && cleanPassword) {
      const { data: createdAuth, error: createAuthErr } = await supabaseAdmin.auth.admin.createUser({
        email: cleanEmail,
        password: cleanPassword,
        email_confirm: true,
        user_metadata: {
          full_name: employee.full_name,
          employee_code: employee.employee_code,
        },
      });
      if (createAuthErr || !createdAuth?.user) {
        return res.status(400).json({
          error: createAuthErr?.message || 'Không thể khởi tạo tài khoản đăng nhập.',
        });
      }
      authUserId = createdAuth.user.id;
    } else {
      return res.status(400).json({
        error: 'Nhân viên chưa có tài khoản Auth; vui lòng nhập cả email và mật khẩu để cấp mới.',
      });
    }

    const dbUpdates = { auth_user_id: authUserId };
    if (cleanEmail) dbUpdates.email = cleanEmail;
    if (cleanUsername !== undefined) dbUpdates.username = cleanUsername;

    const { data: updated, error: dbErr } = await supabaseAdmin
      .from('employees')
      .update(dbUpdates)
      .eq('id', id)
      .select('*')
      .single();

    if (dbErr) {
      return res.status(400).json({ error: dbErr.message });
    }

    await writeAdminAuditLog({
      actorId: req.adminActor.id,
      action: 'UPDATE_CREDENTIALS',
      targetTable: 'employees',
      targetId: id,
      summary: `Cập nhật thông tin đăng nhập cho ${employee.full_name} (${employee.employee_code})`,
      metadata: {
        email_changed: Boolean(cleanEmail && cleanEmail !== employee.email),
        password_reset: Boolean(cleanPassword),
      },
    });

    return res.json({ employee: updated });
  } catch (err) {
    console.error('Update credentials error:', err);
    return res.status(500).json({ error: 'Lỗi máy chủ khi cập nhật thông tin đăng nhập.' });
  }
});

// Khóa / Mở khóa tài khoản / Đánh dấu nghỉ việc (không xóa cứng)
app.patch('/api/admin/employees/:id/lock', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { action, reason } = req.body || {};

  if (!['lock', 'unlock', 'resign'].includes(action)) {
    return res.status(400).json({ error: 'Hành động không hợp lệ (lock | unlock | resign).' });
  }

  if (id === req.adminActor.id && (action === 'lock' || action === 'resign')) {
    return res.status(400).json({ error: 'Không thể tự khóa hoặc cho nghỉ việc tài khoản ADMIN đang đăng nhập.' });
  }

  try {
    const { data: employee, error: fetchError } = await supabaseAdmin
      .from('employees')
      .select('id, auth_user_id, full_name, employee_code, status, is_locked')
      .eq('id', id)
      .single();

    if (fetchError || !employee) {
      return res.status(404).json({ error: 'Không tìm thấy nhân viên.' });
    }

    const shouldLock = action === 'lock' || action === 'resign';

    if (employee.auth_user_id) {
      const { error: banErr } = await supabaseAdmin.auth.admin.updateUserById(
        employee.auth_user_id,
        {
          ban_duration: shouldLock ? '876000h' : 'none',
        },
      );
      if (banErr) {
        return res.status(400).json({ error: banErr.message });
      }
    }

    const updatePayload =
      action === 'lock'
        ? {
            is_locked: true,
            locked_at: new Date().toISOString(),
            locked_reason: reason ? String(reason).trim() : 'Tạm khóa bởi quản trị viên',
          }
        : action === 'resign'
          ? {
              status: 'resigned',
              is_locked: true,
              locked_at: new Date().toISOString(),
              locked_reason: reason ? String(reason).trim() : 'Nhân viên đã nghỉ việc',
              resigned_at: new Date().toISOString().slice(0, 10),
            }
          : {
              is_locked: false,
              locked_at: null,
              locked_reason: null,
              ...(employee.status === 'resigned' ? { status: 'active', resigned_at: null } : {}),
            };

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('employees')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (updateErr) {
      return res.status(400).json({ error: updateErr.message });
    }

    const actionLabels = {
      lock: 'LOCK_ACCOUNT',
      unlock: 'UNLOCK_ACCOUNT',
      resign: 'MARK_RESIGNED',
    };

    const summaryLabels = {
      lock: `Tạm khóa tài khoản ${employee.full_name} (${employee.employee_code})`,
      unlock: `Mở khóa tài khoản ${employee.full_name} (${employee.employee_code})`,
      resign: `Đánh dấu nghỉ việc ${employee.full_name} (${employee.employee_code})`,
    };

    await writeAdminAuditLog({
      actorId: req.adminActor.id,
      action: actionLabels[action],
      targetTable: 'employees',
      targetId: id,
      summary: summaryLabels[action],
      metadata: { reason: reason || null },
    });

    return res.json({ employee: updated });
  } catch (err) {
    console.error('Lock/unlock employee error:', err);
    return res.status(500).json({ error: 'Lỗi máy chủ khi cập nhật trạng thái tài khoản.' });
  }
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Attendance Admin API listening on http://127.0.0.1:${PORT}`);
});
