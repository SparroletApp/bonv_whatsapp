package com.example.whatsapp.service;

import com.example.whatsapp.entity.CampaignEntity;
import com.example.whatsapp.repository.CampaignRepository;
import com.example.whatsapp.repository.WhatsappRepository;
import com.example.whatsapp.util.AppTime;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;


@Slf4j
@Component
@RequiredArgsConstructor
public class CampaignScheduler {

    private final CampaignRepository campaignRepo;
    private final WhatsappRepository messageRepo;
    private final CampaignSender sender;

    @Scheduled(fixedDelay = 30_000)
    public void startDueCampaigns() {

        LocalDateTime now = AppTime.now();

        for (CampaignEntity c :
                campaignRepo.findByStatusAndScheduledAtLessThanEqual("SCHEDULED", now)) {

            try {
                if (campaignRepo.claim(c.getId(), now) == 1) {
                    int count = messageRepo.markPending(c.getId());
                    sender.sendAsync(c.getId());
                    log.info("Started scheduled campaign {} with {} messages", c.getId(), count);
                }
            } catch (Exception e) {
                log.error("Could not start scheduled campaign {}", c.getId(), e);
            }
        }
    }
}