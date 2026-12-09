<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * The original baseline created the message table as `inquirymessage`, while the code queries `InquiryMessage`.
     * Windows MySQL ignores the difference; Linux MySQL (lower_case_table_names=0) does not, so every
     * inquiry query fails there. Rename the table where the database keeps the case it was given.
     */
    public function up(): void
    {
        // With lower_case_table_names=1 every name is stored in lowercase, so the case cannot matter.
        if ((int) DB::selectOne('SELECT @@lower_case_table_names AS v')->v === 1) {
            return;
        }

        $names = array_map(fn ($row) => $row->n, DB::select(
            "SELECT TABLE_NAME AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'inquirymessage'"
        ));

        if (in_array('InquiryMessage', $names, true) || ! in_array('inquirymessage', $names, true)) {
            return;
        }

        // Two steps: a rename that only changes case is refused when lower_case_table_names=2.
        DB::statement('RENAME TABLE `inquirymessage` TO `InquiryMessage_case_fix`');
        DB::statement('RENAME TABLE `InquiryMessage_case_fix` TO `InquiryMessage`');
    }

    /** Deliberately empty: restoring the lowercase name would break messaging again. */
    public function down(): void {}
};
